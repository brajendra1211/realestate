import { markOwnerProspectJoined } from "@/lib/prospects";
import { matchListingToWatches } from "@/lib/watchlist";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { absoluteUrl } from "@/lib/seo";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser, stopBuzzer } from "@/lib/push";
import { filterAgentIdsByAlert } from "@/lib/agentAlerts";
import { isQuietHours, QUIET_HELD_TEXT } from "@/lib/quietHours";
import { emitToAgent } from "@/lib/socket";
import { findNearbyAgentsAround } from "@/lib/agentGeo";
import { geocodeLocation } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import { getSiteSettings } from "@/lib/site-settings";
import { listingPlanDays, splitListingFee } from "@/lib/commission";
import { createAgentListing, type CreateAgentListingInput } from "@/lib/listing";
import { PROPERTY_STATUS_OPTIONS, usesPropertyStatus } from "@/lib/propertyTypeSpec";
import { requestOtp, verifyOtp, normalizeIdentifier, otpWaitMessage } from "@/lib/otp";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import type { ListingRequest, ListingRequestStatus } from "@/generated/prisma";

/**
 * Assisted owner listing:
 *   RENT: owner registers (WhatsApp OTP) and pays for a plan -> owner fills the property
 *   details with location ON -> partners within 5 km get a buzzer (then 10, then 15 km) ->
 *   the first to accept visits the property and verifies it with the owner's OTP -> only then
 *   the listing goes live under that partner's ID and their share of the plan fee reaches their
 *   wallet. Nobody verified within 48 hours -> the request is released to other partners.
 *   SELL: same plan and price, but the request goes ONLY to the admin team (status
 *   ADMIN_DESK). No partner is ever alerted, can see it or accept it.
 */
export class ListingRequestError extends Error {}

export const REQUEST_STATUS_LABEL: Record<ListingRequestStatus, string> = {
  PENDING_PAYMENT: "Payment pending",
  DETAILS_PENDING: "Add your property details",
  SEARCHING: "Finding a partner",
  ACCEPTED: "Partner will verify",
  LINK_SENT: "Details link sent",
  SUBMITTED: "Listing created",
  CANCELLED: "Cancelled",
  ADMIN_DESK: "With our team",
  AWAITING_PAYMENT: "Verified. Pay to go live",
};

const token = () => randomBytes(18).toString("base64url");

// The buzzer rings the partner whose QR code the owner scanned (if they did), then widens 5 km -> 10 km -> 15 km -> every
// partner, one step every STAGE_GAP_MS while nobody accepts.
export const SCANNED_KM = 1; // not a distance: marks the step of the scanned partner
export const EVERYONE_KM = 9999;
export const BUZZ_STAGES_KM = [SCANNED_KM, 5, 10, 15, EVERYONE_KM] as const;
export const radiusLabel = (km: number) => (km >= EVERYONE_KM ? "all partners" : km === SCANNED_KM ? "the partner whose QR was scanned" : `${km} km`);
export const STAGE_GAP_MS = 60 * 1000;
// "Ring everyone" is only for a search that started recently, never for an old one left over at 15 km.
const LADDER_WINDOW_MS = 30 * 60 * 1000;
// A partner must verify on site within this long, otherwise the request is re-opened to other partners.
export const VERIFY_WITHIN_MS = 48 * 60 * 60 * 1000;

/** A search asked for at night has no start time yet: advanceListingRequests() starts it in the morning. */
export const isHeldForMorning = (r: Pick<ListingRequest, "status" | "searchStartedAt">) => r.status === "SEARCHING" && r.searchStartedAt == null;

/** Prisma filter: SEARCHING requests this partner may see and accept right now (only partners inside the current radius were alerted). */
export function visibleToAgentWhere(agentProfileId: string) {
  return {
    status: "SEARCHING" as const,
    alertedAgentIds: { contains: agentProfileId },
  };
}

export const formLink = (r: Pick<ListingRequest, "formToken">) => absoluteUrl(`/list/${r.formToken}`);
export const statusLink = (r: Pick<ListingRequest, "id" | "statusToken">) =>
  absoluteUrl(`/list-property/request/${r.id}?k=${r.statusToken}`);

const idList = (v: string | null | undefined) => (v ?? "").split(",").filter(Boolean);
function alertedIds(r: Pick<ListingRequest, "alertedAgentIds">) {
  return idList(r.alertedAgentIds);
}

/** The same identifier format is used to send and to check an owner's OTP. */
export const otpIdentifierFor = (phone: string) => normalizeIdentifier(phone.replace(/[^\d]/g, "").slice(-10));

/** The one listing plan's fee and who gets what of it. */
export async function getListingFee() {
  const s = await getSiteSettings();
  return splitListingFee(s.basicListingFee, s);
}

export type CreateRequestInput = {
  userId?: string | null;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string | null;
  city: string;
  locality?: string | null;
  placePoint?: unknown;
  propertyType?: string | null;
  purpose?: "RENT" | "SELL";
  referredByAgentCode?: string | null;
};

export async function createListingRequest(input: CreateRequestInput) {
  const ownerName = input.ownerName.trim();
  const ownerPhone = input.ownerPhone.replace(/[^\d+]/g, "");
  const city = input.city.trim();
  if (!ownerName || ownerPhone.replace(/\D/g, "").length < 10 || !city) {
    throw new ListingRequestError("Please enter your name, a valid phone number and your city.");
  }

  const f = await getListingFee();

  const where = [input.locality?.trim(), city].filter(Boolean).join(", ");
  const coords = chosenPoint(input.placePoint) ?? (await geocodeLocation(where).catch(() => null)) ?? (await geocodeLocation(city).catch(() => null));

  const created = await prisma.listingRequest.create({
    data: {
      userId: input.userId ?? null,
      ownerName,
      ownerPhone,
      ownerEmail: input.ownerEmail?.trim() || null,
      city,
      locality: input.locality?.trim() || null,
      propertyType: input.propertyType?.trim() || null,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      purpose: input.purpose === "SELL" ? "SELL" : "RENT",
      amount: f.fee,
      agentSplit: f.agent,
      companySplit: f.company,
      referredByAgentCode: input.referredByAgentCode?.trim().toUpperCase() || null,
      statusToken: token(),
      formToken: token(),
    },
  });
  void markOwnerProspectJoined(created.ownerPhone, created.purpose, created.userId).catch(() => 0);
  return created;
}

/** Creates the Razorpay order for this request. Payment is always online: there is no skip/test path. */
export async function createRequestPaymentOrder(requestId: string) {
  let request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request || (request.status !== "PENDING_PAYMENT" && request.status !== "AWAITING_PAYMENT")) throw new ListingRequestError("This request can't be paid.");
  if (!isRazorpayConfigured()) throw new ListingRequestError("Online payment is not set up yet. Please try again later.");
  // The fee is the one of the day the owner pays, not of the day they asked.
  const f = await getListingFee();
  request = await prisma.listingRequest.update({
    where: { id: request.id },
    data: { plan: "BASIC", amount: f.fee, agentSplit: f.agent, companySplit: f.company },
  });
  const order = await createRazorpayOrder(request.amount, `lreq_${request.id}`);
  if (!order) throw new ListingRequestError("Payment isn't available right now. Please try again shortly.");
  await prisma.listingRequest.update({ where: { id: request.id }, data: { razorpayOrderId: order.id } });
  return { request, order, keyId: process.env.RAZORPAY_KEY_ID ?? null };
}

export async function confirmRequestPaymentRazorpay(requestId: string, orderId: string, paymentId: string, signature: string) {
  const request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request || request.razorpayOrderId !== orderId) throw new ListingRequestError("Payment verification failed.");
  const ok = await verifyPaidOrder({
    orderId,
    paymentId,
    signature,
    amountRupees: request.amount,
    receiptPrefix: `lreq_${request.id}`,
  });
  if (!ok) throw new ListingRequestError("Payment verification failed.");
  return markPaid(request.id);
}

async function markPaid(requestId: string) {
  const before = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId }, select: { purpose: true, status: true } });
  if (before.status === "AWAITING_PAYMENT") return publishPaidRequest(requestId);

  const sell = before.purpose === "SELL";
  const claim = await prisma.listingRequest.updateMany({
    where: { id: requestId, status: "PENDING_PAYMENT" },
    // Legacy web flow. Sell requests land on the admin desk; rent requests wait for the owner's property details.
    data: { status: sell ? "ADMIN_DESK" : "DETAILS_PENDING", paidAt: new Date() },
  });
  const request = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (claim.count === 1) {
    if (sell) await notifyAdminsOfSellRequest(request);
  }
  return request;
}

/** New flow: the owner has paid after the partner verified the property -> the listing goes live under that partner. */
export async function publishPaidRequest(requestId: string) {
  const request = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  const details = parseOwnerDetails(request);
  if (!details || !request.acceptedByAgentId) throw new ListingRequestError("This request has no verified property details.");

  const lock = await prisma.listingRequest.updateMany({
    where: { id: requestId, status: "AWAITING_PAYMENT" },
    data: { status: "SUBMITTED", paidAt: new Date() },
  });
  if (lock.count === 0) return prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });

  // A property for sale is checked and listed by the admin; a rental goes live as soon as the owner pays.
  const review = request.purpose === "SELL";
  try {
    const listing = await createAgentListing(
      request.acceptedByAgentId,
      {
        ...details,
        city: request.city,
        locality: details.locality?.trim() || request.locality,
        listingType: review ? "SALE" : "RENT",
        listingPlan: request.plan,
      },
      { needsAdminApproval: review },
    );
    await prisma.listingRequest.update({ where: { id: requestId }, data: { agentListingId: listing.id } });
    const [owner, agent] = await Promise.all([
      request.userId ? prisma.user.findUnique({ where: { id: request.userId }, select: { id: true, phone: true, email: true } }) : null,
      prisma.agentProfile.findUnique({ where: { id: request.acceptedByAgentId }, include: { user: { select: { id: true, phone: true, email: true } } } }),
    ]);
    if (owner) {
      await notifyUser(
        owner,
        review ? `Payment received. Our team is checking "${listing.title}" and will list it shortly.` : `Payment received. Your property "${listing.title}" is now live.`,
        review ? "Your property is under review" : "Your listing is live",
      ).catch(() => {});
    }
    if (agent) {
      await notifyUser(
        agent.user,
        `${request.ownerName} paid. "${listing.title}" ${review ? "is with the admin team for listing" : "is live"} under your ID and your share is credited.`,
        review ? "Sent for listing" : "Listing live",
      ).catch(() => {});
    }
    if (review) {
      const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, phone: true, email: true }, take: 5 });
      const text = `Property for sale from ${request.ownerName} (${request.ownerPhone}) is paid and waiting. Open Admin > Owner requests > Sell: to be listed.`;
      await Promise.all(admins.map((a) => notifyUser(a, text, "Property waiting to be listed", { href: "/admin/listing-requests" }).catch(() => {})));
    }
    return prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  } catch (error) {
    // Money is already received: go back to AWAITING_PAYMENT so a retry (or the admin) can publish it.
    await prisma.listingRequest.update({ where: { id: requestId }, data: { status: "AWAITING_PAYMENT" } });
    throw error;
  }
}

async function notifyAdminsOfSellRequest(request: Pick<ListingRequest, "ownerName" | "ownerPhone" | "city" | "locality">) {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, phone: true, email: true }, take: 5 });
  const where = [request.locality, request.city].filter(Boolean).join(", ");
  const text = `New SELL request from ${request.ownerName} (${request.ownerPhone}) in ${where}. Open Admin > Owner requests > Sell desk.`;
  await Promise.all(admins.map((a) => notifyUser(a, text, "New sell request", { href: "/admin/listing-requests" }).catch(() => {})));
}

/**
 * Buzzer: every Prime partner within `radiusKm` of the property (partners who timed out earlier are skipped). The first
 * step (SCANNED_KM) rings only the partner whose QR code the owner scanned; without one it goes straight to the next step.
 * The last step (EVERYONE_KM) rings every Prime partner, so a request never stays silent because nobody is nearby.
 */
export async function alertAgents(requestId: string, opts: { radiusKm?: number } = {}): Promise<number> {
  const request = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (request.status !== "SEARCHING") return 0;

  // At night no ring starts; one already widening finishes its few minutes.
  if ((opts.radiusKm == null || opts.radiusKm === BUZZ_STAGES_KM[0]) && isQuietHours()) {
    await prisma.listingRequest.update({ where: { id: request.id }, data: { searchStartedAt: null } });
    return 0;
  }

  const radiusKm = opts.radiusKm ?? (request.buzzRadiusKm || BUZZ_STAGES_KM[0]);
  const skipped = idList(request.skippedAgentIds);
  let ids: string[] = [];
  if (radiusKm === SCANNED_KM) {
    const scanned = request.referredByAgentCode
      ? await prisma.agentProfile.findFirst({
          where: { agentCode: request.referredByAgentCode, status: "APPROVED", primeStatus: true, buzzerAlerts: true, id: { notIn: skipped } },
          select: { id: true },
        })
      : null;
    if (!scanned) return alertAgents(requestId, { radiusKm: BUZZ_STAGES_KM[1] });
    ids = [scanned.id];
  } else if (radiusKm >= EVERYONE_KM) {
    const everyone = await prisma.agentProfile.findMany({
      where: { status: "APPROVED", primeStatus: true, buzzerAlerts: true, id: skipped.length ? { notIn: skipped } : undefined },
      select: { id: true },
      take: 100,
    });
    ids = everyone.map((a) => a.id);
  } else {
    // Around the property AND around the owner's phone, so a partner right next to either one is never missed.
    const places = [request, { latitude: request.ownerLatitude, longitude: request.ownerLongitude }];
    const near = await findNearbyAgentsAround(places, radiusKm, 50, skipped);
    ids = await filterAgentIdsByAlert(near.map((n) => n.agentProfileId), "buzzerAlerts");
  }
  const before = alertedIds(request);
  const fresh = ids.filter((id) => !before.includes(id));
  const all = [...new Set([...before, ...ids])];
  await prisma.listingRequest.update({
    where: { id: request.id },
    data: {
      alertedAgentIds: all.join(","),
      buzzRadiusKm: radiusKm,
      searchStartedAt: request.searchStartedAt ?? new Date(),
      buzzCount: { increment: 1 },
      lastBuzzAt: new Date(),
    },
  });

  const agents = await prisma.agentProfile.findMany({
    where: { id: { in: all }, status: "APPROVED", buzzerAlerts: true },
    include: { user: { select: { id: true, phone: true, email: true } } },
  });
  const where = [request.locality, request.city].filter(Boolean).join(", ");
  const text = `${radiusKm === SCANNED_KM ? `An owner in ${where} scanned your QR code and` : `New owner in ${where}`} needs their property verified. Open Owner Requests in your partner panel and accept it first.`;
  // Partners already alerted at a smaller radius see the card already; on a manual re-buzz everyone in range is pushed again.
  const manual = opts.radiusKm == null;
  await Promise.all(
    agents
      .filter((a) => manual || fresh.includes(a.id))
      .map(async (a) => {
        emitToAgent(a.id, "listing-request:new", { id: request.id, city: request.city, locality: request.locality });
        await sendPushToUser(a.user.id, { title: "New owner listing request", body: text }, { type: "listing-request", requestId: request.id }).catch(() => {});
        await notifyUser(a.user, text, "New owner listing request").catch(() => {});
      }),
  );
  return agents.length;
}

/** (Re)start the cycle (scanned partner, then 5 -> 10 -> 15 km) from scratch, optionally skipping the partner who did not verify in time. */
export async function restartSearch(requestId: string, skipAgentId?: string | null) {
  const request = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  const skipped = [...new Set([...idList(request.skippedAgentIds), ...(skipAgentId ? [skipAgentId] : [])])];
  await prisma.listingRequest.update({
    where: { id: requestId },
    data: {
      status: "SEARCHING",
      acceptedByAgentId: null,
      acceptedAt: null,
      linkSentAt: null,
      alertedAgentIds: null,
      skippedAgentIds: skipped.join(",") || null,
      buzzRadiusKm: 0,
      searchStartedAt: new Date(),
    },
  });
  const reached = await alertAgents(requestId, { radiusKm: BUZZ_STAGES_KM[0] });
  scheduleStages();
  return reached;
}

/**
 * Runs the timers (called by the cron route and whenever the admin / owner pages refresh):
 *  - SEARCHING and nobody accepted: widen the radius every STAGE_GAP_MS (5 -> 10 -> 15 km -> everyone)
 *  - SEARCHING for 48 h, or ACCEPTED but not verified within 48 h: automatic re-buzz to other partners
 */
export async function advanceListingRequests() {
  const now = Date.now();
  const rows = await prisma.listingRequest.findMany({
    where: { status: { in: ["SEARCHING", "ACCEPTED"] } },
  });
  let changed = 0;
  for (const r of rows) {
    if (r.status === "ACCEPTED") {
      if (r.acceptedAt && now - r.acceptedAt.getTime() >= VERIFY_WITHIN_MS) {
        await restartSearch(r.id, r.acceptedByAgentId);
        changed++;
      }
      continue;
    }
    if (isHeldForMorning(r)) {
      if (isQuietHours()) continue;
      // Claim it first: several screens poll at once and partners must not be buzzed twice.
      const claim = await prisma.listingRequest.updateMany({ where: { id: r.id, status: "SEARCHING", searchStartedAt: null }, data: { searchStartedAt: new Date() } });
      if (claim.count === 0) continue;
      await restartSearch(r.id);
      changed++;
      continue;
    }
    if (r.searchStartedAt && now - r.searchStartedAt.getTime() >= VERIFY_WITHIN_MS) {
      await restartSearch(r.id);
      changed++;
      continue;
    }
    const stage = BUZZ_STAGES_KM.findIndex((km) => km === r.buzzRadiusKm);
    const last = r.lastBuzzAt?.getTime() ?? 0;
    const stale = BUZZ_STAGES_KM[stage + 1] === EVERYONE_KM && now - (r.searchStartedAt?.getTime() ?? 0) > LADDER_WINDOW_MS;
    if (stage >= 0 && stage < BUZZ_STAGES_KM.length - 1 && !stale && now - last >= STAGE_GAP_MS) {
      // Claim the step first: several screens poll at once and partners must not be buzzed twice.
      const claim = await prisma.listingRequest.updateMany({
        where: { id: r.id, status: "SEARCHING", buzzRadiusKm: r.buzzRadiusKm, lastBuzzAt: r.lastBuzzAt },
        data: { lastBuzzAt: new Date() },
      });
      if (claim.count === 0) continue;
      await alertAgents(r.id, { radiusKm: BUZZ_STAGES_KM[stage + 1] });
      changed++;
    }
  }
  return changed;
}

export const REBUZZ_COOLDOWN_MS = 60 * 1000;

let lastAdvance = 0;
/** Same as advanceListingRequests, at most every 10 seconds: partners' buzzer polls keep the ladder moving. */
export async function advanceListingRequestsThrottled() {
  if (Date.now() - lastAdvance < 10_000) return 0;
  lastAdvance = Date.now();
  return advanceListingRequests();
}

/** Widens the ladder on time even when no screen is open (the cron route and polls remain the safety net). */
function scheduleStages() {
  for (let step = 1; step < BUZZ_STAGES_KM.length; step++) {
    const t = setTimeout(() => {
      advanceListingRequests().catch((e) => console.error("listing request escalation failed", e));
    }, step * STAGE_GAP_MS + 1500);
    t.unref?.();
  }
}

/**
 * The owner's "Ring buzzer" button (no payment), once a minute, only while nobody has accepted:
 *  - searching: the partners in range ring again
 *  - an old unpaid request: it joins the current flow and starts ringing (payment comes after verification)
 */
export async function rebuzzRequest(requestId: string) {
  const request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new ListingRequestError("Request not found.");
  if (request.status === "PENDING_PAYMENT") {
    await prisma.listingRequest.update({ where: { id: requestId }, data: { status: "SEARCHING", searchStartedAt: new Date() } });
    const reached = await alertAgents(requestId, { radiusKm: BUZZ_STAGES_KM[0] });
    if (isQuietHours()) throw new ListingRequestError(QUIET_HELD_TEXT);
    scheduleStages();
    return reached;
  }
  if (request.acceptedByAgentId) throw new ListingRequestError("A partner has already accepted. Please call your partner.");
  if (request.status !== "SEARCHING") throw new ListingRequestError("This request can't be rung now.");
  if (isQuietHours()) {
    await alertAgents(requestId); // only marks it for the morning
    throw new ListingRequestError(QUIET_HELD_TEXT);
  }
  const wait = request.lastBuzzAt ? request.lastBuzzAt.getTime() + REBUZZ_COOLDOWN_MS - Date.now() : 0;
  if (wait > 0) throw new ListingRequestError(`Please wait ${Math.ceil(wait / 1000)} seconds before buzzing again.`);
  // Ringing an old request again starts the ladder afresh, so it can widen to everyone once more.
  if (Date.now() - (request.searchStartedAt?.getTime() ?? 0) > LADDER_WINDOW_MS) return restartSearch(requestId);
  return alertAgents(requestId);
}

/** First partner to accept wins (atomic). */
export async function acceptListingRequest(requestId: string, agentProfileId: string) {
  const request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new ListingRequestError("Request not found.");
  if (!alertedIds(request).includes(agentProfileId)) {
    throw new ListingRequestError("This request was not sent to you.");
  }
  const partner = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { status: true, primeStatus: true } });
  if (!partner || partner.status !== "APPROVED" || !partner.primeStatus) {
    throw new ListingRequestError("Only active Prime partners can accept owner requests.");
  }

  const claim = await prisma.listingRequest.updateMany({
    where: { id: requestId, status: "SEARCHING" },
    data: { status: "ACCEPTED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  if (claim.count === 0) throw new ListingRequestError("Another partner has already accepted this request.");

  // Once accepted the request disappears from every other partner's screen.
  for (const other of alertedIds(request).filter((id) => id !== agentProfileId)) {
    emitToAgent(other, "listing-request:taken", { id: requestId });
  }
  void stopBuzzer(alertedIds(request), requestId).catch(() => {});
  return prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
}

export async function markLinkSent(requestId: string, agentProfileId: string) {
  await prisma.listingRequest.updateMany({
    where: { id: requestId, acceptedByAgentId: agentProfileId, status: { in: ["ACCEPTED", "LINK_SENT"] } },
    data: { status: "LINK_SENT", linkSentAt: new Date() },
  });
}

export async function getRequestByFormToken(formToken: string) {
  return prisma.listingRequest.findUnique({
    where: { formToken },
    include: { acceptedAgent: { include: { user: { select: { name: true, phone: true } } } } },
  });
}

export type OwnerListingInput = Omit<
  CreateAgentListingInput,
  "city" | "locality" | "latitude" | "longitude" | "listingType" | "listingPlan" | "masterPropertyId"
> & { locality?: string | null; latitude: number; longitude: number };

/**
 * The owner submits the property details (rent requests only; sell requests are admin-handled).
 * The listing is NOT created yet: the details are stored on the request and the buzzer rings
 * partners within 5 km. The listing goes live only after a partner verifies on site (verifyAndPublish).
 */
export async function submitOwnerListing(formToken: string, input: OwnerListingInput) {
  const request = await prisma.listingRequest.findUnique({ where: { formToken } });
  if (!request || request.purpose === "SELL") throw new ListingRequestError("This link is not active.");
  if (request.status === "SUBMITTED" || (request.detailsJson && request.status !== "DETAILS_PENDING")) {
    throw new ListingRequestError("Your property details have already been submitted.");
  }
  if (request.status !== "DETAILS_PENDING" && request.status !== "ACCEPTED" && request.status !== "LINK_SENT") {
    throw new ListingRequestError("This link is not active.");
  }

  if (!input.title.trim() || !input.description.trim() || !input.exactAddress.trim() || !(input.price > 0)) {
    throw new ListingRequestError("Please check the details you entered (title, description, address and rent are required).");
  }
  if (input.images.length === 0) throw new ListingRequestError("Please add at least one photo of the property.");
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    throw new ListingRequestError("Please turn on your location so we can find a partner near your property.");
  }

  const legacyAccepted = request.acceptedByAgentId != null; // partner was assigned before the owner filled the form
  const claim = await prisma.listingRequest.updateMany({
    where: { id: request.id, status: request.status, detailsJson: null },
    data: {
      detailsJson: JSON.stringify(input),
      detailsAt: new Date(),
      latitude: input.latitude,
      longitude: input.longitude,
      locality: input.locality?.trim() || request.locality,
      status: legacyAccepted ? "ACCEPTED" : "SEARCHING",
      searchStartedAt: legacyAccepted ? null : new Date(),
      acceptedAt: legacyAccepted ? new Date() : null,
    },
  });
  if (claim.count === 0) throw new ListingRequestError("Your property details have already been submitted.");

  if (!legacyAccepted) {
    await alertAgents(request.id, { radiusKm: BUZZ_STAGES_KM[0] });
    scheduleStages();
  } else if (request.acceptedByAgentId) {
    const agent = await prisma.agentProfile.findUnique({
      where: { id: request.acceptedByAgentId },
      include: { user: { select: { id: true, phone: true, email: true } } },
    });
    if (agent) {
      await notifyUser(agent.user, `${request.ownerName} submitted the property details. Visit and verify it with their OTP.`, "Owner details ready").catch(() => {});
    }
  }
  return { id: request.id, statusToken: request.statusToken };
}

export function parseOwnerDetails(r: Pick<ListingRequest, "detailsJson">): OwnerListingInput | null {
  if (!r.detailsJson) return null;
  try {
    return JSON.parse(r.detailsJson) as OwnerListingInput;
  } catch {
    return null;
  }
}

async function requireVerifiable(requestId: string, agentProfileId: string) {
  const request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request || request.acceptedByAgentId !== agentProfileId) throw new ListingRequestError("This request is not assigned to you.");
  if (request.status !== "ACCEPTED" && request.status !== "LINK_SENT") throw new ListingRequestError("This request is not waiting for verification.");
  if (!parseOwnerDetails(request)) throw new ListingRequestError("Add the property details first, then ask the owner for the OTP.");
  return request;
}

/** Step 1 of verification: the partner is at the property and asks for the owner's OTP (sent to the owner's WhatsApp). */
export async function sendVerifyOtp(requestId: string, agentProfileId: string) {
  const request = await requireVerifiable(requestId, agentProfileId);
  const result = await requestOtp(otpIdentifierFor(request.ownerPhone));
  if (!result.sent) {
    throw new ListingRequestError(result.retryAfter ? otpWaitMessage(result.retryAfter) : "We couldn't send the OTP to the owner. Please try again in a minute.");
  }
  return { channel: result.channel };
}

/**
 * Step 2: the owner reads out the OTP. The property is now verified; the owner pays the plan fee
 * and only then does the listing go live under the partner's ID (publishPaidRequest).
 */
export async function verifyAndPublish(requestId: string, agentProfileId: string, code: string) {
  const request = await requireVerifiable(requestId, agentProfileId);
  if (!(await verifyOtp(otpIdentifierFor(request.ownerPhone), code.trim()))) {
    throw new ListingRequestError("That OTP is not correct or has expired.");
  }
  const lock = await prisma.listingRequest.updateMany({
    where: { id: request.id, status: { in: ["ACCEPTED", "LINK_SENT"] }, acceptedByAgentId: agentProfileId },
    data: { status: "AWAITING_PAYMENT", verifiedAt: new Date() },
  });
  if (lock.count === 0) throw new ListingRequestError("This request has already been verified.");
  if (request.userId) {
    const owner = await prisma.user.findUnique({ where: { id: request.userId }, select: { id: true, phone: true, email: true } });
    if (owner) {
      const text = "Your partner verified your property. Open the app and pay the listing fee to take it live.";
      await sendPushToUser(owner.id, { title: "Property verified", body: text }, { type: "listing-request", requestId: request.id }).catch(() => {});
      await notifyUser(owner, text, "Property verified").catch(() => {});
    }
  }
  return prisma.listingRequest.findUniqueOrThrow({ where: { id: request.id } });
}

/** The partner at the property fills in everything (the owner does not): stored until the owner's OTP verifies it. */
export async function submitDetailsByAgent(requestId: string, agentProfileId: string, input: OwnerListingInput) {
  const request = await prisma.listingRequest.findUnique({ where: { id: requestId } });
  if (!request || request.acceptedByAgentId !== agentProfileId) throw new ListingRequestError("This request is not assigned to you.");
  if (request.status !== "ACCEPTED" && request.status !== "LINK_SENT") throw new ListingRequestError("This request is not open for details.");
  if (!input.title.trim() || !input.description.trim() || !input.exactAddress.trim() || !(input.price > 0)) {
    throw new ListingRequestError("Please fill the title, description, address and price.");
  }
  if (input.images.length === 0) throw new ListingRequestError("Please add at least one photo of the property.");
  await prisma.listingRequest.update({
    where: { id: request.id },
    data: {
      detailsJson: JSON.stringify(input),
      detailsAt: new Date(),
      latitude: Number.isFinite(input.latitude) ? input.latitude : request.latitude,
      longitude: Number.isFinite(input.longitude) ? input.longitude : request.longitude,
      locality: input.locality?.trim() || request.locality,
      propertyType: input.propertyType,
    },
  });
  return { id: request.id };
}

/**
 * Owner starts (Sell / Rent Out): the number is OTP-verified, the request is created and the buzzer rings the
 * listing area straight away (5 km, then 10, then 15). No payment and no property details are needed yet.
 */
export async function startOwnerRequest(input: {
  userId: string;
  ownerName: string;
  ownerPhone: string;
  purpose: "RENT" | "SELL";
  latitude: number;
  longitude: number;
  ownerLatitude?: number | null;
  ownerLongitude?: number | null;
  city: string;
  locality?: string | null;
  propertyType?: string | null;
  societyName?: string | null;
  bhk?: number | null;
  areaSqft?: number | null;
  landSize?: string | null;
  expectedPrice?: number | null;
  propertyStatus?: string | null;
  referredByAgentCode?: string | null;
}) {
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    throw new ListingRequestError("Please turn on your location. We use it to find partners near your property.");
  }
  // One live request per property: pressing Start twice must not create a copy, but a second property is a new request.
  const open = await prisma.listingRequest.findFirst({
    where: {
      userId: input.userId,
      purpose: input.purpose,
      status: { in: ["SEARCHING", "ACCEPTED", "LINK_SENT", "AWAITING_PAYMENT"] },
      city: input.city.trim() || "Nearby",
      locality: input.locality?.trim() || null,
      propertyType: input.propertyType?.trim() || null,
      societyName: input.societyName?.trim() || null,
      bhk: input.bhk || null,
      areaSqft: input.areaSqft || null,
      landSize: input.landSize?.trim() || null,
    },
    orderBy: { createdAt: "desc" },
  });
  if (open) {
    await rebuzzRequest(open.id).catch(() => 0); // within the one-minute gap it is already ringing
    return { ...open, existing: true };
  }

  const f = await getListingFee();
  const request = await prisma.listingRequest.create({
    data: {
      userId: input.userId,
      ownerName: input.ownerName.trim(),
      ownerPhone: input.ownerPhone.replace(/[^\d+]/g, ""),
      city: input.city.trim() || "Nearby",
      locality: input.locality?.trim() || null,
      propertyType: input.propertyType?.trim() || null,
      societyName: input.societyName?.trim() || null,
      bhk: input.bhk || null,
      areaSqft: input.areaSqft || null,
      landSize: input.landSize?.trim() || null,
      expectedPrice: input.expectedPrice || null,
      // Only a sale of a home or commercial unit has one, and only one of the three known values.
      propertyStatus:
        input.purpose === "SELL" && usesPropertyStatus(input.propertyType) && PROPERTY_STATUS_OPTIONS.some((o) => o.value === input.propertyStatus)
          ? input.propertyStatus
          : null,
      latitude: input.latitude,
      longitude: input.longitude,
      ownerLatitude: Number.isFinite(input.ownerLatitude) ? input.ownerLatitude : null,
      ownerLongitude: Number.isFinite(input.ownerLongitude) ? input.ownerLongitude : null,
      purpose: input.purpose,
      amount: f.fee,
      agentSplit: f.agent,
      companySplit: f.company,
      referredByAgentCode: input.referredByAgentCode?.trim().toUpperCase() || null,
      status: "SEARCHING",
      searchStartedAt: new Date(),
      statusToken: token(),
      formToken: token(),
    },
  });
  void markOwnerProspectJoined(request.ownerPhone, request.purpose, request.userId).catch(() => 0);
  await alertAgents(request.id, { radiusKm: BUZZ_STAGES_KM[0] });
  scheduleStages();
  const saved = await prisma.listingRequest.findUniqueOrThrow({ where: { id: request.id } });
  return { ...saved, existing: false };
}

/** Admin: hand a request to a specific partner (or re-open the search). */
export async function adminAssignRequest(requestId: string, agentProfileId: string | null) {
  const request = await prisma.listingRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (request.status === "SUBMITTED" || request.status === "CANCELLED" || request.status === "PENDING_PAYMENT" || request.status === "DETAILS_PENDING" || request.status === "AWAITING_PAYMENT") {
    throw new ListingRequestError("This request can't be reassigned now.");
  }
  // A legacy web sell request stays with the admin team.
  if (request.status === "ADMIN_DESK") {
    throw new ListingRequestError("This request is on the admin sell desk.");
  }
  if (agentProfileId) {
    await prisma.listingRequest.update({
      where: { id: requestId },
      data: { status: "ACCEPTED", acceptedByAgentId: agentProfileId, acceptedAt: new Date(), alertedAgentIds: [...new Set([...alertedIds(request), agentProfileId])].join(",") },
    });
    const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, include: { user: { select: { id: true, phone: true, email: true } } } });
    if (agent) {
      const text = `Admin assigned you an owner listing request: ${request.ownerName} (${request.ownerPhone}) in ${request.city}. Visit the property, check the details and photos, and verify with the owner's OTP.`;
      emitToAgent(agentProfileId, "listing-request:new", { id: request.id, city: request.city });
      await sendPushToUser(agent.user.id, { title: "Owner request assigned", body: text }, { type: "owner-assigned", requestId }).catch(() => {});
      await notifyUser(agent.user, text, "Owner request assigned").catch(() => {});
    }
  } else {
    await restartSearch(requestId, request.acceptedByAgentId);
  }
}

export async function cancelRequest(requestId: string, note?: string) {
  await prisma.listingRequest.update({ where: { id: requestId }, data: { status: "CANCELLED", adminNote: note ?? null } });
}

/** Admin: a sell request has been dealt with (listing created or owner served). */
export async function adminCompleteRequest(requestId: string, note?: string) {
  const done = await prisma.listingRequest.updateMany({
    where: { id: requestId, status: "ADMIN_DESK" },
    data: { status: "SUBMITTED", adminNote: note ?? null },
  });
  if (done.count === 0) throw new ListingRequestError("This request is not on the sell desk.");
}

/** One line with what the owner told us: society, BHK or plot size, and the price / rent they expect. */
export function ownerAsk(r: { purpose: string; societyName: string | null; bhk: number | null; areaSqft: number | null; landSize: string | null; expectedPrice: number | null; propertyStatus?: string | null }) {
  return [
    r.societyName,
    r.propertyStatus ? PROPERTY_STATUS_OPTIONS.find((o) => o.value === r.propertyStatus)?.label ?? null : null,
    r.bhk ? `${r.bhk >= 6 ? "6+" : r.bhk} BHK` : null,
    r.areaSqft ? `${r.areaSqft.toLocaleString("en-IN")} sq ft` : null,
    r.landSize,
    r.expectedPrice ? `${r.purpose === "SELL" ? "Price" : "Rent"} ₹${r.expectedPrice.toLocaleString("en-IN")}${r.purpose === "SELL" ? "" : "/month"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Called when the admin lists a property that was waiting for review: the paid listing period starts now,
 * matching buyers are alerted and the owner is told. Does nothing for listings that did not come from an owner.
 */
export async function onOwnerListingApproved(agentListingId: string) {
  const request = await prisma.listingRequest.findFirst({ where: { agentListingId, purpose: "SELL" } });
  if (!request) return;
  const now = new Date();
  const days = listingPlanDays(request.plan);
  const listing = await prisma.agentListing.update({
    where: { id: agentListingId },
    data: { listingExpiresAt: new Date(now.getTime() + days * 86_400_000), isDelisted: false, delistedAt: null },
  });
  void matchListingToWatches(agentListingId).catch(() => {});
  const owner = request.userId ? await prisma.user.findUnique({ where: { id: request.userId }, select: { id: true, phone: true, email: true } }) : null;
  if (owner) await notifyUser(owner, `Good news: your property "${listing.title}" is now listed.`, "Your property is listed").catch(() => {});
}
