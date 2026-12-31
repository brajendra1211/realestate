import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser, stopBuzzer } from "@/lib/push";
import { isQuietHours, ringAt, QUIET_HELD_TEXT, QUIET_TEXT } from "@/lib/quietHours";
import { emitToAgent } from "@/lib/socket";
import { findNearbyAgents, agentPoint } from "@/lib/agentGeo";
import { filterAgentIdsByAlert } from "@/lib/agentAlerts";
import { haversineDistanceKm } from "@/lib/geo";
import { absoluteUrl } from "@/lib/seo";
import { logBuzz, type BuzzLogInput } from "@/lib/buzzLog";
import { listingBriefFor } from "@/lib/listingBrief";
import { buyerPartner } from "@/lib/buyerPartner";
import type { BuyerInterest } from "@/generated/prisma";

/**
 * The buzzer. It starts by itself when a visitor verifies their number (OTP) on a property, never on payment, and a
 * buyer (after unlocking) or the listing's owner can press the Buzzer button under the property to ring again.
 *   0 min -> the listing's own partner
 *   1 min -> every Prime partner within 5 km
 *   2 min -> within 10 km
 *   3 min -> within 15 km
 *   4 min -> every Prime partner
 * At night nothing starts: cycleStartedAt is set to the morning and the ladder runs from there.
 * A partner who accepts gets the contact of the person ringing, and if they are not the partner who listed the
 * property they are attached to it (shown under the property and in the admin panel).
 *
 * Who can see a request is computed from its age every time a partner's panel polls, so the steps work even if
 * the server restarted. advanceInterest() sends the push / WhatsApp / socket buzz of each step; it runs from
 * timers, from partners' polls and from the cron route, and a step is never buzzed twice.
 */
export class BuyerInterestError extends Error {}

/** The buzzer closes at the first accept. Only the admin can put more partners on a buyer, up to this many. */
export const MAX_ACCEPTORS = 5;

export const PHASES = [
  { afterMs: 0, radiusKm: 0, label: "listing partner" },
  { afterMs: 60_000, radiusKm: 5, label: "5 km" },
  { afterMs: 120_000, radiusKm: 10, label: "10 km" },
  { afterMs: 180_000, radiusKm: 15, label: "15 km" },
  { afterMs: 240_000, radiusKm: Infinity, label: "everyone" },
] as const;

/** Pressing Buzzer again is allowed once the previous buzz has run for this long. */
export const REBUZZ_COOLDOWN_MS = 60_000;

function phaseIndex(ageMs: number) {
  let idx = 0;
  PHASES.forEach((p, i) => {
    if (ageMs >= p.afterMs) idx = i;
  });
  return idx;
}

const ids = (csv: string | null | undefined) => (csv ?? "").split(",").filter(Boolean);

export const shopLink = (agentCode: string) => absoluteUrl(`/shop/${agentCode}?for=all`);

function scheduleEscalations(interestId: string) {
  PHASES.forEach((p, i) => {
    if (i === 0) return;
    const t = setTimeout(() => {
      advanceInterest(interestId, "TIMER").catch((e) => console.error("buyer interest escalation failed", e));
    }, p.afterMs + 500);
    t.unref?.();
  });
}

/** Buzzes every step of the ladder that is due and has not been buzzed yet (safe to call as often as you like). */
export async function advanceInterest(interestId: string, source = "POLL") {
  const i = await prisma.buyerInterest.findUnique({ where: { id: interestId } });
  if (!i || i.status === "CLOSED") return 0;
  const age = Date.now() - i.cycleStartedAt.getTime();
  if (age < 0) return 0; // held until the morning
  const target = phaseIndex(age);
  let buzzed = 0;
  for (let step = i.phaseRun + 1; step <= target; step++) {
    // Claiming the step first means two callers never buzz the same step twice.
    const claim = await prisma.buyerInterest.updateMany({ where: { id: interestId, phaseRun: step - 1 }, data: { phaseRun: step } });
    if (claim.count === 0) break;
    buzzed += await runPhase(interestId, step, source);
  }
  return buzzed;
}

let lastAdvance = 0;
/** Moves every open buzz along. Called by the cron route and (at most every 10 s) by partners' polls. */
export async function advanceOpenInterests(force = false, source = "POLL") {
  if (!force && Date.now() - lastAdvance < 10_000) return 0;
  lastAdvance = Date.now();
  const open = await prisma.buyerInterest.findMany({
    where: { status: { in: ["OPEN", "ACCEPTED"] }, phaseRun: { lt: PHASES.length - 1 }, cycleStartedAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } },
    select: { id: true },
    take: 100,
  });
  let n = 0;
  for (const o of open) n += await advanceInterest(o.id, source).catch(() => 0);
  return n;
}

function describe(i: Pick<BuyerInterest, "listingType" | "propertyType" | "bedrooms" | "listingLocality" | "listingCity" | "listingPrice">) {
  const type = i.propertyType.replace(/_/g, " ").toLowerCase();
  const bhk = i.bedrooms ? `${i.bedrooms} BHK ` : "";
  const where = [i.listingLocality, i.listingCity].filter(Boolean).join(", ");
  const price = `₹${i.listingPrice.toLocaleString("en-IN")}${i.listingType === "RENT" ? "/mo" : ""}`;
  return `${bhk}${type} for ${i.listingType === "RENT" ? "rent" : "sale"}${where ? ` in ${where}` : ""} around ${price}`;
}

async function audienceFor(interest: BuyerInterest, phase: number): Promise<string[]> {
  const p = PHASES[phase];
  if (phase === 0) return interest.primaryAgentId ? [interest.primaryAgentId] : [];
  if (p.radiusKm === Infinity || interest.latitude == null || interest.longitude == null) {
    const all = await prisma.agentProfile.findMany({ where: { status: "APPROVED", primeStatus: true }, select: { id: true }, take: 100 });
    return all.map((a) => a.id);
  }
  const near = await findNearbyAgents(interest.latitude, interest.longitude, p.radiusKm, 100);
  return near.map((n) => n.agentProfileId);
}

// The last step reaches everyone; the buzzer counts as ringing for one more minute after that.
export const RINGING_MS = PHASES[PHASES.length - 1].afterMs + 60_000;

/** Buzz the partners that became eligible at this step (and weren't buzzed before). Every result is written to BuzzLog. */
export async function runPhase(interestId: string, phase: number, source = "API") {
  const interest = await prisma.buyerInterest.findUnique({ where: { id: interestId }, include: { _count: { select: { acceptances: true } } } });
  if (!interest || interest.status === "CLOSED" || interest._count.acceptances > 0) return 0;
  // A booked property is not buzzed any more.
  const target = await prisma.agentListing.findUnique({ where: { id: interest.agentListingId }, select: { isBooked: true } });
  if (target?.isBooked || (await outOfDate([interest])).has(interest.id)) return 0;

  const base = { interestId, agentListingId: interest.agentListingId, city: interest.listingCity, locality: interest.listingLocality, phase, source };
  const logs: BuzzLogInput[] = [];

  const already = new Set(ids(interest.notifiedAgentIds));
  const taken = new Set((await prisma.buyerInterestAcceptance.findMany({ where: { interestId }, select: { agentId: true } })).map((a) => a.agentId));
  const raw = (await audienceFor(interest, phase)).filter((id) => id !== interest.leftAgentId);
  const fresh = raw.filter((id) => !already.has(id) && !taken.has(id));
  const audience = await filterAgentIdsByAlert(fresh, "buzzerAlerts");
  const alertsOff = fresh.filter((id) => !audience.includes(id));

  const agents = audience.length
    ? await prisma.agentProfile.findMany({
        where: { id: { in: audience }, status: "APPROVED", primeStatus: true },
        include: { user: { select: { id: true, phone: true, email: true, liveLatitude: true, liveLongitude: true, liveLocationAt: true } } },
      })
    : [];
  const found = new Set(agents.map((a) => a.id));
  const codes = new Map(
    (await prisma.agentProfile.findMany({ where: { id: { in: raw } }, select: { id: true, agentCode: true } })).map((a) => [a.id, a.agentCode]),
  );

  logs.push({
    ...base,
    event: "STEP",
    result: agents.length ? "OK" : "SKIPPED",
    detail: `${PHASES[phase].label}: ${raw.length} in range, ${fresh.length} not rung before, ${alertsOff.length} have buzzer alerts off, ${agents.length} rung.${
      phase === 0 && raw.length === 0 ? " This listing has no partner of its own." : ""
    }${phase > 0 && (interest.latitude == null || interest.longitude == null) ? " The listing has no map location, so every Prime partner is in range." : ""}`,
  });
  for (const id of alertsOff) logs.push({ ...base, event: "SKIPPED", agentId: id, agentCode: codes.get(id), result: "SKIPPED", detail: "Buzzer alerts are switched off for this partner." });
  for (const id of audience.filter((x) => !found.has(x))) logs.push({ ...base, event: "SKIPPED", agentId: id, agentCode: codes.get(id), result: "SKIPPED", detail: "Not an approved Prime partner." });

  if (agents.length > 0) {
    await prisma.buyerInterest.update({
      where: { id: interest.id },
      data: { notifiedAgentIds: [...already, ...audience].join(","), buzzCount: { increment: 1 } },
    });
  }

  const isPrimary = (id: string) => id === interest.primaryAgentId;
  await Promise.all(
    agents.map(async (a) => {
      const owner = interest.requesterRole === "OWNER";
      const who = interest.leftAgentId ? "A buyer who is changing their channel partner" : "A buyer";
      const text = isPrimary(a.id)
        ? owner
          ? `The owner of your listing "${interest.listingTitle}" is ringing you. Open Buyer Leads, accept and call them now.`
          : `${who} is ringing about your listing "${interest.listingTitle}". Open Buyer Leads, accept and call them now.`
        : owner
          ? `An owner near you needs a partner for: ${describe(interest)}. Open Buyer Leads and accept first to get their number.`
          : `${who} wants a property like this: ${describe(interest)}. Open Buyer Leads and accept first to get their number and show your listings.`;
      const here = agentPoint(a);
      const distanceKm =
        here && interest.latitude != null && interest.longitude != null
          ? Math.round(haversineDistanceKm(here, { latitude: interest.latitude, longitude: interest.longitude }) * 10) / 10
          : null;
      const where = here ? (a.user.liveLocationAt && a.user.liveLatitude != null && here.latitude === a.user.liveLatitude ? "live GPS" : "shop address") : "no location saved";
      emitToAgent(a.id, "buyer-interest:new", { id: interest.id });
      const push = await sendPushToUser(a.user.id, { title: owner ? "Owner is ringing" : "Buyer wants to see a property", body: text }, { type: "buyer-interest", interestId: interest.id }).catch((e) => ({ reason: `error: ${e instanceof Error ? e.message : e}` }));
      const msg = await notifyUser(a.user, text, owner ? "Owner is ringing" : "Buyer wants to see a property").catch(() => false);
      const pr = push as { successCount?: number; reason?: string; errors?: unknown };
      const pushed = (pr.successCount ?? 0) > 0;
      const pushNote = pushed ? "push delivered" : pr.reason ? `push not sent (${pr.reason})` : `push failed (${JSON.stringify(pr.errors ?? []).slice(0, 200)})`;
      logs.push({
        ...base,
        event: "SENT",
        agentId: a.id,
        agentCode: a.agentCode,
        distanceKm,
        result: pushed || msg ? "OK" : "FAILED",
        detail: `${isPrimary(a.id) ? "Listing partner. " : ""}Location from ${where}. ${pushNote}; WhatsApp/email ${msg ? "sent" : "not sent"}.`,
      });
    }),
  );
  await logBuzz(logs);
  return agents.length;
}

export type VisibleInterest = {
  id: string;
  title: string;
  summary: string;
  where: string;
  price: number;
  kind: string;
  listedBy: string;
  listedByLabel: string;
  distanceKm: number | null;
  stage: string;
  primary: boolean;
  /** "BUYER" or "OWNER": who is ringing. */
  requesterRole: string;
  /** This buyer had a partner and is looking for another one. */
  changing: boolean;
  buzzCount: number;
  createdAt: Date;
  cycleStartedAt: Date;
};

/** The open buyer requests this partner can see right now (no buyer contact included). */
export async function visibleInterestsForAgent(agentProfileId: string): Promise<VisibleInterest[]> {
  const agent = await prisma.agentProfile.findUnique({
    where: { id: agentProfileId },
    select: { status: true, primeStatus: true, shopLatitude: true, shopLongitude: true, user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } } },
  });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) return [];
  // A partner's poll also moves due buzz steps along (pushes), so escalation never depends on a timer surviving a restart.
  void advanceOpenInterests().catch(() => {});

  // Open to take only while no partner has accepted.
  const open = await prisma.buyerInterest.findMany({
    where: {
      status: { in: ["OPEN", "ACCEPTED"] },
      cycleStartedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000), lte: new Date() },
      acceptances: { none: { agentId: agentProfileId } },
    },
    include: { _count: { select: { acceptances: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const now = Date.now();
  const inReach = open.filter((i) => i._count.acceptances === 0 && canSee(i, agentProfileId, agent, now));
  const old = await outOfDate(inReach);
  const visible = inReach.filter((i) => !old.has(i.id));
  return Promise.all(
    visible.map(async (i) => {
      const brief = await listingBriefFor(i.agentListingId, agentProfileId);
      const here = agentPoint(agent);
      const distanceKm =
        i.latitude != null && i.longitude != null && here
          ? Math.round(haversineDistanceKm(here, { latitude: i.latitude, longitude: i.longitude }) * 10) / 10
          : null;
      const phase = PHASES[phaseIndex(now - i.cycleStartedAt.getTime())];
      return {
        id: i.id,
        title: i.listingTitle,
        summary: describe(i),
        where: [i.listingLocality, i.listingCity].filter(Boolean).join(", "),
        price: i.listingPrice,
        kind: `${i.bedrooms ? `${i.bedrooms} BHK ` : ""}${i.propertyType.replace(/_/g, " ").toLowerCase()} for ${i.listingType === "RENT" ? "rent" : "sale"}`,
        listedBy: brief?.listedBy ?? "ADMIN",
        listedByLabel: brief?.listedByLabel ?? "Company (admin) listing",
        distanceKm,
        stage: phase.radiusKm === 0 ? "Listing partner" : phase.radiusKm === Infinity ? "All partners" : `Within ${phase.radiusKm} km`,
        primary: i.primaryAgentId === agentProfileId,
        requesterRole: i.requesterRole,
        changing: i.leftAgentId != null,
        buzzCount: i.buzzCount,
        createdAt: i.createdAt,
        cycleStartedAt: i.cycleStartedAt,
      };
    }),
  );
}

function canSee(
  i: BuyerInterest,
  agentProfileId: string,
  agent: Parameters<typeof agentPoint>[0],
  now = Date.now(),
) {
  if (i.primaryAgentId === agentProfileId) return true;
  // Partners the admin buzzed on purpose (or an earlier phase already buzzed) can always see it.
  if (ids(i.notifiedAgentIds).includes(agentProfileId)) return true;
  if (i.leftAgentId === agentProfileId) return false;
  const phase = phaseIndex(now - i.cycleStartedAt.getTime());
  if (phase === 0) return false;
  const radius = PHASES[phase].radiusKm;
  if (radius === Infinity) return true;
  if (i.latitude == null || i.longitude == null) return true; // listing has no location: open to all after the first minute
  const here = agentPoint(agent);
  if (!here) return false;
  return haversineDistanceKm(here, { latitude: i.latitude, longitude: i.longitude }) <= radius;
}

/**
 * Of these buzzes, the ones from before their buyer got a partner: nobody can accept them any more, so nobody is shown
 * or rung for them. One the admin rang afterwards is a change of partner and still counts.
 */
async function outOfDate(buzzes: Pick<BuyerInterest, "id" | "buyerId" | "requesterRole" | "agentListingId" | "cycleStartedAt">[]) {
  const buyers = buzzes.filter((b) => b.requesterRole === "BUYER");
  if (!buyers.length) return new Set<string>();
  // Every partner's app asks this every few seconds, so only a buyer who got a partner meanwhile is looked at closely.
  const buyerId = { in: buyers.map((b) => b.buyerId) };
  const since = new Date(Math.min(...buyers.map((b) => b.cycleStartedAt.getTime())));
  const [accepted, paid] = await Promise.all([
    prisma.buyerInterest.findMany({ where: { buyerId, acceptances: { some: { acceptedAt: { gt: since } } } }, select: { buyerId: true } }),
    prisma.agentShopUnlock.findMany({ where: { buyerId, createdAt: { gt: since } }, select: { buyerId: true } }),
  ]);
  const maybe = new Set([...accepted, ...paid].map((r) => r.buyerId));
  const old = await Promise.all(
    buyers.filter((b) => maybe.has(b.buyerId)).map(async (b) => {
      const partner = (await partnerOfBuyer(b.buyerId, b.agentListingId))?.partner;
      return partner && partner.since > b.cycleStartedAt ? [b.id] : [];
    }),
  );
  return new Set(old.flat());
}

/** The first eligible partner to accept gets the buyer's number. */
export async function acceptBuyerInterest(interestId: string, agentProfileId: string) {
  const interest = await prisma.buyerInterest.findUnique({ where: { id: interestId }, include: { _count: { select: { acceptances: true } } } });
  if (!interest) throw new BuyerInterestError("Request not found.");
  if (interest.status === "CLOSED") throw new BuyerInterestError("This request has been closed.");
  const agent = await prisma.agentProfile.findUnique({
    where: { id: agentProfileId },
    select: { status: true, primeStatus: true, shopLatitude: true, shopLongitude: true, user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } } },
  });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) {
    throw new BuyerInterestError("Only active Prime partners can accept buyer requests.");
  }
  if (!canSee(interest, agentProfileId, agent)) throw new BuyerInterestError("This request is not available to you yet.");
  if (interest._count.acceptances > 0) throw new BuyerInterestError("Another partner has already accepted this buyer.");
  if ((await outOfDate([interest])).has(interest.id)) throw new BuyerInterestError("This buyer already has a partner.");

  // Claim first: of two partners pressing Accept together only one gets the buyer.
  const claim = await prisma.buyerInterest.updateMany({
    where: { id: interestId, status: "OPEN" },
    data: { status: "ACCEPTED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  if (claim.count === 0) throw new BuyerInterestError("Another partner has already accepted this buyer.");
  await prisma.buyerInterestAcceptance.create({ data: { interestId, agentId: agentProfileId } });
  // Not the partner who listed it? Then they are attached to this property from now on.
  await attachAgentToListing(interest.agentListingId, agentProfileId, "BUZZ");
  void logBuzz({ event: "ACCEPT", source: "API", interestId, agentListingId: interest.agentListingId, agentId: agentProfileId, city: interest.listingCity, locality: interest.listingLocality, result: "OK", detail: "Partner accepted the buzzer." });
  void tellRequesterAccepted(interest, agentProfileId).catch(() => {});

  // It disappears from every other partner's screen.
  for (const other of ids(interest.notifiedAgentIds).filter((x) => x !== agentProfileId)) {
    emitToAgent(other, "buyer-interest:taken", { id: interestId });
  }
  void stopBuzzer(ids(interest.notifiedAgentIds), interestId).catch(() => {});
  return prisma.buyerInterest.findUniqueOrThrow({ where: { id: interestId } });
}

// An admin ring counts as ringing again; with phaseRun at the last step the ladder timer does not ring a second time.
const restartedRinging = () => ({ cycleStartedAt: new Date(), phaseRun: PHASES.length - 1 });

/** The ladder from its first step: now, or in the morning (phaseRun -1 = not even the first step has rung) if it is night. */
const freshLadder = () => ({ cycleStartedAt: ringAt(), phaseRun: isQuietHours() ? -1 : 0 });

/** Admin: buzz everyone again / assign a partner / close. */
export async function adminRebuzzInterest(interestId: string) {
  const interest = await prisma.buyerInterest.findUniqueOrThrow({ where: { id: interestId } });
  if (interest.status === "CLOSED") throw new BuyerInterestError("This request is closed.");
  const quiet = isQuietHours();
  await prisma.buyerInterest.update({ where: { id: interestId }, data: { notifiedAgentIds: null, ...(quiet ? freshLadder() : restartedRinging()) } });
  if (quiet) return 0;
  return runPhase(interestId, PHASES.length - 1, "ADMIN");
}

/**
 * Admin: buzz ONLY the chosen partners (no widening to other partners).
 * Returns how many approved Prime partners were actually buzzed.
 */
export async function adminBuzzSelectedAgents(interestId: string, agentProfileIds: string[]) {
  const interest = await prisma.buyerInterest.findUniqueOrThrow({ where: { id: interestId } });
  if (interest.status === "CLOSED") throw new BuyerInterestError("This request is closed.");
  if (interest.status === "ACCEPTED") throw new BuyerInterestError('A partner has already accepted. Use "Assign directly" to add another partner.');
  if (isQuietHours()) throw new BuyerInterestError(`${QUIET_TEXT} You can still assign the buyer to a partner directly.`);

  const agents = await prisma.agentProfile.findMany({
    where: { id: { in: [...new Set(agentProfileIds)] }, status: "APPROVED", primeStatus: true, buzzerAlerts: true },
    include: { user: { select: { id: true, phone: true, email: true } } },
  });
  if (agents.length === 0) throw new BuyerInterestError("No eligible partner selected (must be approved Prime with buzzer alerts ON).");

  const already = new Set(ids(interest.notifiedAgentIds));
  agents.forEach((a) => already.add(a.id));
  await prisma.buyerInterest.update({
    where: { id: interestId },
    data: { notifiedAgentIds: [...already].join(","), buzzCount: { increment: 1 }, ...restartedRinging() },
  });

  await Promise.all(
    agents.map(async (a) => {
      const text = `Admin sent you a buyer request: ${describe(interest)}. Open Buyer Leads and accept to get their number.`;
      emitToAgent(a.id, "buyer-interest:new", { id: interest.id });
      await sendPushToUser(a.user.id, { title: "Buyer wants to see a property", body: text }, { type: "buyer-interest", interestId }).catch(() => {});
      await notifyUser(a.user, text, "Buyer wants to see a property").catch(() => {});
    }),
  );
  return agents.length;
}

/** Admin: buzz only the partners the admin mapped to this pincode (Area routing). */
export async function adminBuzzAreaAgents(interestId: string, pincode: string) {
  const assignments = await prisma.areaAgentAssignment.findMany({ where: { pincode: pincode.trim() }, select: { agentId: true } });
  if (assignments.length === 0) throw new BuyerInterestError(`No partners are mapped to pincode ${pincode}.`);
  return adminBuzzSelectedAgents(interestId, assignments.map((a) => a.agentId));
}

/** Attaches a partner to a listing (no-op for the partner who listed it). */
export async function attachAgentToListing(agentListingId: string, agentProfileId: string, source: "BUZZ" | "ADMIN") {
  const listing = await prisma.agentListing.findUnique({ where: { id: agentListingId }, select: { agentId: true } });
  if (!listing || listing.agentId === agentProfileId) return false;
  await prisma.agentListingAttachedAgent.upsert({
    where: { agentListingId_agentId: { agentListingId, agentId: agentProfileId } },
    create: { agentListingId, agentId: agentProfileId, source },
    update: {},
  });
  return true;
}

async function tellRequesterAccepted(interest: BuyerInterest, agentProfileId: string) {
  const [agent, user] = await Promise.all([
    prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { agentCode: true, user: { select: { name: true } } } }),
    prisma.user.findUnique({ where: { id: interest.buyerId }, select: { id: true, phone: true, email: true } }),
  ]);
  if (!agent || !user) return;
  await notifyUser(user, `Partner ${agent.agentCode ?? agent.user.name} accepted your buzzer for "${interest.listingTitle}" and will contact you shortly.`, "A partner accepted your buzzer");
}

export async function adminAssignInterest(interestId: string, agentProfileId: string) {
  const forListing = await prisma.buyerInterest.findUnique({ where: { id: interestId }, select: { agentListingId: true } });
  if (forListing) await attachAgentToListing(forListing.agentListingId, agentProfileId, "ADMIN");
  await prisma.buyerInterestAcceptance.upsert({
    where: { interestId_agentId: { interestId, agentId: agentProfileId } },
    create: { interestId, agentId: agentProfileId },
    update: {},
  });
  await prisma.buyerInterest.updateMany({
    where: { id: interestId, status: "OPEN" },
    data: { status: "ACCEPTED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, include: { user: { select: { id: true, phone: true, email: true } } } });
  if (agent) {
    const text = "Admin assigned you a buyer for a property. Open Buyer Leads to call them and share your listings.";
    emitToAgent(agentProfileId, "buyer-interest:new", { id: interestId });
    await sendPushToUser(agent.user.id, { title: "Buyer assigned to you", body: text }, { type: "buyer-assigned", interestId }).catch(() => {});
    await notifyUser(agent.user, text, "Buyer assigned to you").catch(() => {});
  }
}

export async function closeInterest(interestId: string, note?: string) {
  await prisma.buyerInterest.update({ where: { id: interestId }, data: { status: "CLOSED", adminNote: note ?? null } });
}

/** Ends a buyer's buzzes: they changed partner, or paid on a partner's QR code. A booked property stays with its partner. */
export async function closeBuyerBuzzes(buyerId: string, note: string) {
  const open = await prisma.buyerInterest.findMany({
    where: { buyerId, requesterRole: "BUYER", status: { not: "CLOSED" } },
    select: { id: true, agentListingId: true, status: true, notifiedAgentIds: true },
  });
  const booked = await bookedAmong(open.map((i) => i.agentListingId));
  const ending = open.filter((i) => !booked.has(i.agentListingId));
  await prisma.buyerInterest.updateMany({ where: { id: { in: ending.map((i) => i.id) } }, data: { status: "CLOSED", adminNote: note } });
  for (const i of ending.filter((x) => x.status === "OPEN")) {
    for (const agentId of ids(i.notifiedAgentIds)) emitToAgent(agentId, "buyer-interest:taken", { id: i.id });
    void stopBuzzer(ids(i.notifiedAgentIds), i.id).catch(() => {});
  }
}

const bookedAmong = async (listingIds: string[]) =>
  new Set((await prisma.agentListing.findMany({ where: { id: { in: listingIds }, isBooked: true }, select: { id: true } })).map((l) => l.id));

/** The buyer's last change of partner: what came before it no longer counts, and that partner is not rung for them. */
const lastChange = (buyerId: string) =>
  prisma.partnerChange.findFirst({ where: { kind: "PROPERTY", requestId: buyerId }, orderBy: { createdAt: "desc" }, select: { agentId: true, createdAt: true } });
type Change = Awaited<ReturnType<typeof lastChange>>;

const afterChange = (change: Change) => ({ createdAt: { gt: change?.createdAt ?? new Date(0) } });

/**
 * The buyer's one partner for every property (see buyerPartner): the one who accepted their buzzer, or whose QR code they
 * paid on, whichever is later. Or the buzz on another property than this one that still waits. Null: they may ring here.
 */
export async function partnerOfBuyer(buyerId: string, agentListingId?: string) {
  const since = afterChange(await lastChange(buyerId));
  const agent = { select: { id: true, agentCode: true, status: true, primeStatus: true, user: { select: { name: true, phone: true } } } } as const;
  const [rows, shops] = await Promise.all([
    prisma.buyerInterest.findMany({
      where: { buyerId, requesterRole: "BUYER", status: { not: "CLOSED" }, ...since },
      select: { agentListingId: true, listingTitle: true, cycleStartedAt: true, acceptances: { select: { acceptedAt: true, agent } } },
    }),
    prisma.agentShopUnlock.findMany({ where: { buyerId, ...since }, select: { createdAt: true, agent } }),
  ]);
  const booked = await bookedAmong(rows.map((r) => r.agentListingId));
  const took = (at: Date, a: (typeof shops)[number]["agent"]) => ({
    at,
    active: a.status === "APPROVED" && a.primeStatus,
    partner: { agentId: a.id, name: a.user.name, code: a.agentCode, phone: a.user.phone },
  });
  return buyerPartner(
    [
      ...rows
        .filter((r) => r.agentListingId !== agentListingId || r.acceptances.length > 0)
        .map((r) => ({
          title: r.listingTitle,
          booked: booked.has(r.agentListingId),
          startedAt: r.cycleStartedAt,
          acceptances: r.acceptances.map((a) => took(a.acceptedAt, a.agent)),
        })),
      ...shops.map((s) => ({ title: "their property search", booked: false, startedAt: s.createdAt, acceptances: [took(s.createdAt, s.agent)] })),
    ],
    Date.now(),
  );
}

export type BuzzRequester = { id: string; role: string };

/** The buzzer under a property for the person looking at it: where it stands, whether they may press it, and their partner if they already have one. */
export async function buzzerFor(user: BuzzRequester | undefined | null, listing: { id: string; agentId: string | null; isBooked: boolean }) {
  if (!user || (user.role !== "BUYER" && user.role !== "OWNER")) return { buzz: null, canBuzz: false, yourPartner: null, changing: false };
  const { ownerOwnsListing } = await import("@/lib/access");
  const [buzz, owns, change] = await Promise.all([buzzStatusFor(user.id, listing.id), ownerOwnsListing(user.id, listing.id), lastChange(user.id)]);
  const yourPartner = user.role === "BUYER" && !owns ? await partnerOfBuyer(user.id, listing.id) : null;
  // The button goes away once a partner has accepted, and for an owner whose property already has a partner.
  const canBuzz = !listing.isBooked && !buzz?.acceptedBy.length && !(listing.agentId && owns) && !yourPartner;
  /** They left their partner and have not rung for a new one yet. */
  const changing = canBuzz && !buzz && change != null;
  return { buzz, canBuzz, yourPartner, changing };
}

/**
 * The buzzer of a property. A buyer with a verified number, or the owner who listed it, can ring while
 * no partner has accepted: the ladder restarts (listing partner now, then 5 / 10 / 15 km, then everyone). An owner
 * whose property already has a partner calls that partner instead.
 */
export async function ringListingBuzzer(requester: BuzzRequester, agentListingId: string) {
  const { ownerOwnsListing } = await import("@/lib/access");
  if (requester.role !== "BUYER" && requester.role !== "OWNER") throw new BuyerInterestError("Only buyers and owners can use the buzzer.");
  // Someone who verified as a buyer first can still be the owner of a listing.
  const isOwner = await ownerOwnsListing(requester.id, agentListingId);
  // A buyer needs only the OTP-verified number: the partner calls them about payment, the visit and the details.
  if (requester.role === "OWNER" && !isOwner) throw new BuyerInterestError("This is not your listing.");
  const l = await prisma.agentListing.findUnique({ where: { id: agentListingId }, include: { masterProperty: true } });
  if (!l || l.isDelisted || l.approvalStatus !== "APPROVED") throw new BuyerInterestError("This listing is not live.");
  if (l.isBooked) throw new BuyerInterestError("This property is already booked.");
  if (isOwner && l.agentId) throw new BuyerInterestError("Your partner is already on this property. Please call your partner.");
  const other = isOwner ? null : await partnerOfBuyer(requester.id, l.id);
  if (other?.partner) throw new BuyerInterestError(`Your partner is ${other.partner.name}. Please ask them about this property too, or change your channel partner first.`);
  if (other) throw new BuyerInterestError(`Your buzzer for "${other.waitingFor}" is still open. You can ring here if nobody accepts it within 24 hours.`);

  const change = await lastChange(requester.id);
  const existing = await prisma.buyerInterest.findFirst({
    where: { buyerId: requester.id, agentListingId, ...afterChange(change) },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { acceptances: true } } },
  });

  if (existing) {
    if (existing.status === "CLOSED") throw new BuyerInterestError("This request was closed by our team.");
    if (existing._count.acceptances > 0) throw new BuyerInterestError("A partner has already accepted. They will contact you.");
    if (existing.cycleStartedAt.getTime() > Date.now()) throw new BuyerInterestError(QUIET_HELD_TEXT);
    const wait = existing.cycleStartedAt.getTime() + REBUZZ_COOLDOWN_MS - Date.now();
    if (wait > 0) throw new BuyerInterestError(`Please wait ${Math.ceil(wait / 1000)} seconds before buzzing again.`);
    await prisma.buyerInterest.update({
      where: { id: existing.id },
      data: {
        ...freshLadder(),
        rebuzzCount: { increment: 1 },
        notifiedAgentIds: null,
        status: "OPEN",
      },
    });
    void logBuzz({ event: "RING", source: "API", interestId: existing.id, agentListingId: l.id, city: l.masterProperty?.city, locality: l.masterProperty?.locality, result: "OK", detail: `${requester.role} pressed Buzz again.` });
    await startLadder(existing.id);
    return existing.id;
  }

  const leftAgentId = isOwner ? null : (change?.agentId ?? null);
  // A listing with no partner of its own (or only the one this buyer left) rings the first partner attached to it.
  const primaryAgentId =
    l.agentId && l.agentId !== leftAgentId
      ? l.agentId
      : ((
          await prisma.agentListingAttachedAgent.findFirst({
            where: { agentListingId: l.id, agent: { status: "APPROVED" }, ...(leftAgentId && { agentId: { not: leftAgentId } }) },
            orderBy: { createdAt: "asc" },
            select: { agentId: true },
          })
        )?.agentId ?? null);
  const created = await prisma.buyerInterest.create({
    data: {
      buyerId: requester.id,
      requesterRole: isOwner ? "OWNER" : requester.role,
      agentListingId: l.id,
      primaryAgentId,
      leftAgentId,
      latitude: l.masterProperty?.latitude ?? null,
      longitude: l.masterProperty?.longitude ?? null,
      listingTitle: l.title,
      listingCity: l.masterProperty?.city ?? null,
      listingLocality: l.masterProperty?.locality ?? null,
      listingType: l.listingType,
      propertyType: l.propertyType,
      listingPrice: l.price,
      bedrooms: l.bedrooms ?? null,
      ...freshLadder(),
    },
  });
  void logBuzz({ event: "RING", source: "API", interestId: created.id, agentListingId: l.id, city: l.masterProperty?.city, locality: l.masterProperty?.locality, result: "OK", detail: `${requester.role} rang the buzzer${primaryAgentId ? "" : " (listing has no partner)"}${leftAgentId ? ", changing partner" : ""}.` });
  await startLadder(created.id);
  return created.id;
}

async function startLadder(interestId: string) {
  if (isQuietHours()) return; // advanceOpenInterests() starts it in the morning
  await runPhase(interestId, 0, "API");
  scheduleEscalations(interestId);
}

export type ListingPartnerInfo = { userId: string; code: string | null; name: string; shopName: string | null; phone: string | null; role: "LISTING" | "ATTACHED" };

/**
 * The partner who listed the property plus the partners attached to it (shown only to people who may see contacts).
 * Only the first one has a number here: the others are shown by name and code.
 */
export async function partnersOfListing(agentListingId: string): Promise<ListingPartnerInfo[]> {
  const agent = { select: { agentCode: true, shopName: true, user: { select: { id: true, name: true, phone: true } } } } as const;
  const l = await prisma.agentListing.findUnique({
    where: { id: agentListingId },
    select: { agent, attachedAgents: { orderBy: { createdAt: "asc" }, select: { agent } } },
  });
  if (!l) return [];
  return [...(l.agent ? [l.agent] : []), ...l.attachedAgents.map((a) => a.agent)].map((a, i) => ({
    userId: a.user.id,
    code: a.agentCode,
    name: a.user.name,
    shopName: a.shopName,
    phone: i === 0 ? a.user.phone : null,
    role: a === l.agent ? "LISTING" : "ATTACHED",
  }));
}

export type BuzzStatus = {
  /** True while the ladder is still widening (the last step is the 4th minute). */
  ringing: boolean;
  stage: string;
  rebuzzInSeconds: number;
  acceptedBy: string[];
  /** Shown instead of the usual line, for example when the buzzer waits for the morning. */
  note: string | null;
  /** Ended by our team. */
  closed: boolean;
};

/** Where this person's buzz on this property stands (for the Buzzer button's status line). */
export async function buzzStatusFor(requesterId: string, agentListingId: string): Promise<BuzzStatus | null> {
  const i = await prisma.buyerInterest.findFirst({
    where: { buyerId: requesterId, agentListingId, ...afterChange(await lastChange(requesterId)) },
    orderBy: { createdAt: "desc" },
    include: { acceptances: { select: { agent: { select: { agentCode: true, user: { select: { name: true } } } } } } },
  });
  if (!i) return null;
  // The person watching the button also moves the ladder along, so a step never waits for a timer that died with a restart.
  if (i.status !== "CLOSED" && i.phaseRun < PHASES.length - 1) void advanceInterest(i.id, "POLL").catch(() => {});
  const age = Date.now() - i.cycleStartedAt.getTime();
  const phase = PHASES[phaseIndex(age)];
  const held = age < 0 && i.status !== "CLOSED" && i.acceptances.length === 0;
  return {
    note: held ? QUIET_HELD_TEXT : null,
    closed: i.status === "CLOSED",
    ringing: !held && i.status !== "CLOSED" && i.acceptances.length === 0 && age < RINGING_MS,
    stage: phase.radiusKm === 0 ? "the listing partner" : phase.radiusKm === Infinity ? "all partners" : `partners within ${phase.radiusKm} km`,
    rebuzzInSeconds: held ? 0 : Math.max(0, Math.ceil((REBUZZ_COOLDOWN_MS - age) / 1000)),
    acceptedBy: i.acceptances.map((a) => a.agent.agentCode ?? a.agent.user.name),
  };
}
