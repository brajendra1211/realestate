import { Prisma } from "@/generated/prisma";
import { dbBudget } from "@/lib/dbBudget";
import { createWatchRequirement } from "@/lib/watchlist";
import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { tellAdmins } from "@/lib/notifications";
import { notifyUser } from "@/lib/notify";
import { PLACE_SELECT, agentPlaces, findNearbyAgents, findNearbyAgentsAround, mergeNearby, nearestKm } from "@/lib/agentGeo";
import { geocodeLocation, geocodeWithFallback } from "@/lib/geocode";
import { findAssignedAgentsForLocation } from "@/lib/areaRouting";
import { emitToAgent, emitToDispatch } from "@/lib/socket";
import { filterAgentsByAlert } from "@/lib/agentAlerts";
import { sendPushToUser, stopBuzzer } from "@/lib/push";
import { isQuietHours, ringAt, QUIET_TEXT } from "@/lib/quietHours";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { computeSplit } from "@/lib/commission";
import { haversineDistanceKm } from "@/lib/geo";
import { getSiteSettings } from "@/lib/site-settings";
import { tellPartner } from "@/lib/b2bNotice";
import { requirementRows, type DetailRow } from "@/lib/requirementRows";

export class DispatchServiceError extends Error {}

/** DispatchNotification.batch of a partner who must never be rung for this request (did not show up, or was changed). */
export const EXCLUDED_BATCH = 0;
const BATCH_SIZE = 8; // "5-10 nearest Prime agents" — §3.5
// PDF 1 Page 4 & 5, PDF 2 Page 7: Cascade Broadcast Radius Ladder
// Batch 1 (5km radius) -> Batch 2 (10km radius) -> Batch 3 (Citywide 25km radius)
// The customer picks 1/3/5 km; if nobody there accepts, the radius keeps widening.
const RADIUS_LADDER_KM = [1, 3, 5, 10, 25];
const nextRungKm = (radiusKm: number) => RADIUS_LADDER_KM.find((r) => r > radiusKm);

// Buzzer limits (client PDF §33/34/55): max 3 buzzes a day with a 1 hour gap
// between them, max 3 a week, and the buzzer only works inside 5 km of where
// the customer first searched (valid for 7 days).
export const BUZZER_MAX_PER_DAY = 3;
export const BUZZER_MAX_PER_WEEK = 3;
export const BUZZER_GAP_MS = 60 * 60 * 1000;
export const BUZZER_GEOFENCE_KM = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const HIGH_PRIORITY_BUDGET = 10_000_000; // ₹1 Crore+

export type DispatchPurposeInput = "RENT" | "BUY" | "SELL" | "LETOUT";

export type CreateDispatchInput = {
  buyerId: string;
  latitude: number;
  longitude: number;
  purpose?: DispatchPurposeInput;
  radiusKm?: number;
  societyName?: string | null;
  propertyType?: string | null;
  bhk?: number | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetLabel?: string | null;
};

function normalizeRadius(value: number | undefined) {
  return value === 1 || value === 3 || value === 5 ? value : 5;
}

// Throws DispatchServiceError("buzzerDailyLimit" | "buzzerWeeklyLimit" |
// "buzzerCooldown" | "buzzerOutOfArea"). Called before any payment is taken.
export async function assertBuzzerAllowed(buyerId: string, latitude: number, longitude: number) {
  const now = Date.now();
  const recent = await prisma.dispatchRequest.findMany({
    // A paid Rent requirement (Daily Task) is not a buzz.
    where: { buyerId, amount: { gt: 0 }, requirementDetails: { equals: Prisma.DbNull }, createdAt: { gte: new Date(now - WEEK_MS) } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, latitude: true, longitude: true },
  });
  if (recent.length === 0) return;

  const origin = recent[0];
  if (haversineDistanceKm({ latitude, longitude }, { latitude: origin.latitude, longitude: origin.longitude }) > BUZZER_GEOFENCE_KM) {
    throw new DispatchServiceError("buzzerOutOfArea");
  }
  if (recent.length >= BUZZER_MAX_PER_WEEK) throw new DispatchServiceError("buzzerWeeklyLimit");
  const today = recent.filter((r) => now - r.createdAt.getTime() < DAY_MS);
  if (today.length >= BUZZER_MAX_PER_DAY) throw new DispatchServiceError("buzzerDailyLimit");
  const last = recent[recent.length - 1];
  if (now - last.createdAt.getTime() < BUZZER_GAP_MS) throw new DispatchServiceError("buzzerCooldown");
}

export const BUZZER_ERROR_TEXT: Record<string, string> = {
  buzzerDailyLimit: "You have used all 3 buzzers for today. Please try again tomorrow.",
  buzzerWeeklyLimit: "You have used all 3 buzzers for this week. Please try again next week.",
  buzzerCooldown: "Please wait 1 hour between buzzers.",
  buzzerQuietHours: `${QUIET_TEXT} Please try again in the morning. You have not been charged.`,
  buzzerOutOfArea: "The buzzer only works within 5 km of the area where you first searched.",
};

// The dispatch trigger reuses the exact unlock-pass payment/split —
// docs/platform-requirements.md §3.17's monetization table has only one
// "unlock pass" revenue line, not a second one for dispatch, so this
// mirrors src/lib/unlock.ts's createUnlockOrder/verifyAndUnlockListing shape
// rather than inventing a separate charge.
export async function createDispatchOrder(input: CreateDispatchInput) {
  await assertBuzzerAllowed(input.buyerId, input.latitude, input.longitude);
  // Nobody pays for a search that cannot ring yet (a Buy requirement goes to the company, not to partners).
  if (input.purpose !== "BUY" && isQuietHours()) throw new DispatchServiceError("buzzerQuietHours");
  if (!isRazorpayConfigured()) throw new DispatchServiceError("paymentUnavailable");

  const settings = await getSiteSettings();
  const order = await createRazorpayOrder(settings.unlockPassAmount, `dispatch_${input.buyerId}_${Date.now()}`);
  return { order, keyId: order ? process.env.RAZORPAY_KEY_ID ?? null : null };
}

export async function verifyAndStartDispatch(
  input: CreateDispatchInput,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
) {
  const settings = await getSiteSettings();
  const valid = await verifyPaidOrder({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
    amountRupees: settings.unlockPassAmount,
    receiptPrefix: `dispatch_${input.buyerId}_`,
  });
  if (!valid) throw new DispatchServiceError("invalidSignature");
  // One paid order starts exactly one dispatch, however often this is replayed.
  const already = await prisma.dispatchRequest.findFirst({ where: { razorpayOrderId } });
  if (already) return already;
  return createDispatchRecordAndCascade(input, razorpayOrderId);
}

async function createDispatchRecordAndCascade(
  input: CreateDispatchInput,
  razorpayOrderId: string | null,
  overrides?: { amount: number; agentSplit: number; companySplit: number; excludeAgentId: string }
) {
  if (!overrides) await assertBuzzerAllowed(input.buyerId, input.latitude, input.longitude);
  const purpose = input.purpose ?? "RENT";
  const radiusKm = normalizeRadius(input.radiusKm);
  const isBuy = purpose === "BUY";
  let amount = overrides?.amount;
  let agentSplit = overrides?.agentSplit;
  let companySplit = overrides?.companySplit;
  if (amount === undefined || agentSplit === undefined || companySplit === undefined) {
    const settings = await getSiteSettings();
    const split = computeSplit(settings.unlockPassAmount, settings.unlockAgentSplitPercent);
    amount = settings.unlockPassAmount;
    agentSplit = split.agentSplit;
    companySplit = split.companySplit;
  }

  // The customer may be looking somewhere else than where they are (sitting in Delhi, wants Noida).
  const area = !isBuy && input.societyName?.trim() ? await geocodeLocation(input.societyName.trim()).catch(() => null) : null;

  const dispatch = await prisma.dispatchRequest.create({
    data: {
      areaLatitude: area?.latitude ?? null,
      areaLongitude: area?.longitude ?? null,
      buyerId: input.buyerId,
      latitude: input.latitude,
      longitude: input.longitude,
      amount,
      agentSplit,
      companySplit,
      razorpayOrderId,
      currentRadiusKm: radiusKm,
      currentBatch: 1,
      purpose,
      selectedRadiusKm: radiusKm,
      societyName: input.societyName ?? null,
      propertyType: input.propertyType ?? null,
      bhk: input.bhk ?? null,
      budgetMin: dbBudget(input.budgetMin),
      budgetMax: dbBudget(input.budgetMax),
      budgetLabel: input.budgetLabel ?? null,
      highPriority: isBuy && (input.budgetMax ?? input.budgetMin ?? 0) >= HIGH_PRIORITY_BUDGET,
      // BUY leads are handled by company staff — they never go to partners.
      status: isBuy ? "COMPANY" : "SEARCHING",
      ...(isBuy ? { agentSplit: 0, companySplit: amount } : {}),
      ...(overrides ? { notifications: { create: { agentId: overrides.excludeAgentId, batch: EXCLUDED_BATCH } } } : {}),
    },
    include: { buyer: { select: { id: true, name: true, phone: true, email: true } } },
  });

  if (isBuy) {
    await notifyUser(
      dispatch.buyer,
      "Thank you for submitting your BUY requirement. Your lead has been assigned to our Headquarters Deal Team. Our Property Expert will call you shortly with the best verified options.",
      "Your BUY requirement is registered"
    );
    return dispatch;
  }

  await startCascade(dispatch.id, input.latitude, input.longitude, radiusKm);
  return dispatch;
}

// §3.7's no-show escalation: "customer can escalate to customer care, who
// broadcasts to 5-10 new nearby agents using the customer's existing unique
// booking code." Reuses the exact same cascade engine as a paid dispatch
// (findNearbyAgents, batch/radius widening, Socket.io push, BullMQ
// timeout) — the only difference is amount: 0 (no new charge; the
// customer already paid for the original engagement) and the no-show
// agent is excluded from ever being re-matched to this escalation.
export async function createFreeDispatchForEscalation(
  buyerId: string,
  latitude: number,
  longitude: number,
  excludeAgentId: string
) {
  return createDispatchRecordAndCascade(
    { buyerId, latitude, longitude },
    null,
    { amount: 0, agentSplit: 0, companySplit: 0, excludeAgentId }
  );
}

/** Rings the first batch now, or in the morning if it is night: advanceDueDispatches() then finds its minute over. */
async function startCascade(dispatchRequestId: string, latitude: number, longitude: number, radiusKm: number) {
  if (!isQuietHours()) {
    await dispatchBatch(dispatchRequestId, latitude, longitude, 1, radiusKm);
    return;
  }
  await prisma.dispatchRequest.update({
    where: { id: dispatchRequestId },
    data: { currentBatch: 0, currentRadiusKm: radiusKm, batchStartedAt: new Date(ringAt().getTime() - BATCH_TIMEOUT_MS) },
  });
}

// Notifies the next 5-10 nearest not-yet-notified Prime agents, pushes a
// live update to the customer's radar screen, and arms the 1-minute
// batch-timeout job — §3.5's "radar-style live UI" + cascade mechanics.
async function dispatchBatch(
  dispatchRequestId: string,
  latitude: number,
  longitude: number,
  batch: number,
  radiusKm: number
) {
  const alreadyNotified = await prisma.dispatchNotification.findMany({
    where: { dispatchRequestId },
    select: { agentId: true },
  });
  const excludeAgentIds = alreadyNotified.map((n) => n.agentId);

  // Two places are searched: where the customer is, and the area they typed (if it was found on the map).
  // At each place an admin's pincode assignment takes priority over the radius search — "call random na jaakar
  // sirf aur sirf unhi chuninda area agents ko jayegi" (client's Agent Registration doc).
  // Partners who switched buzzer alerts OFF in their app are skipped entirely.
  const search = async (lat: number, lng: number) => {
    const assigned = await filterAgentsByAlert(await findAssignedAgentsForLocation(lat, lng, excludeAgentIds), "buzzerAlerts");
    if (assigned.length > 0) return assigned;
    return filterAgentsByAlert(await findNearbyAgents(lat, lng, radiusKm, BATCH_SIZE * 3, excludeAgentIds), "buzzerAlerts");
  };
  const area = await prisma.dispatchRequest.findUnique({ where: { id: dispatchRequestId }, select: { areaLatitude: true, areaLongitude: true } });
  const places = [await search(latitude, longitude)];
  if (area?.areaLatitude != null && area.areaLongitude != null) places.push(await search(area.areaLatitude, area.areaLongitude));
  const nearby = mergeNearby(places, BATCH_SIZE);

  if (nearby.length === 0) {
    // Nobody at this rung — widen immediately and try again rather than
    // persisting this batch and waiting out a full minute for an empty
    // radius. The "1-minute accept timer" (§3.5) only starts once agents
    // are actually notified, below.
    const widerKm = nextRungKm(radiusKm);
    if (widerKm !== undefined) {
      return dispatchBatch(dispatchRequestId, latitude, longitude, batch + 1, widerKm);
    }
    await expireDispatch(dispatchRequestId);
    return { notifiedCount: 0 };
  }

  await prisma.$transaction([
    prisma.dispatchNotification.createMany({
      data: nearby.map((a) => ({ dispatchRequestId, agentId: a.agentProfileId, batch })),
    }),
    prisma.dispatchRequest.update({
      where: { id: dispatchRequestId },
      data: { currentBatch: batch, currentRadiusKm: radiusKm, batchStartedAt: new Date() },
    }),
  ]);

  for (const agent of nearby) {
    emitToAgent(agent.agentProfileId, "dispatch:new", {
      dispatchRequestId,
      latitude,
      longitude,
      distanceKm: Math.round(agent.distanceKm * 10) / 10,
      batch,
    });
  }
  emitToDispatch(dispatchRequestId, "dispatch:batch", {
    batch,
    radiusKm,
    agentsNotified: nearby.length,
  });
  await ringPartners(dispatchRequestId, nearby.map((a) => a.agentProfileId));

  scheduleBatchTimeout(dispatchRequestId, batch);
  return { notifiedCount: nearby.length };
}

/** One line describing what the customer wants, for the partner's buzzer. */
export function dispatchSummary(d: { purpose: string; propertyType: string | null; bhk: number | null }) {
  const type = d.propertyType ? d.propertyType.replace(/_/g, " ").toLowerCase() : "property";
  return `${d.bhk ? `${d.bhk >= 6 ? "6+" : d.bhk} BHK ` : ""}${type} ${d.purpose === "RENT" ? "on rent" : `(${d.purpose.toLowerCase()})`}`;
}

/** Rings the phone of every partner in this batch (the socket event only reaches an open website tab). */
async function ringPartners(dispatchRequestId: string, agentProfileIds: string[]) {
  const [dispatch, agents] = await Promise.all([
    prisma.dispatchRequest.findUnique({ where: { id: dispatchRequestId } }),
    prisma.agentProfile.findMany({
      where: { id: { in: agentProfileIds }, status: "APPROVED" },
      select: { user: { select: { id: true, phone: true, email: true } } },
    }),
  ]);
  if (!dispatch) return;
  const near = dispatch.societyName ? ` Area: ${dispatch.societyName}.` : "";
  const text = `A customer near you wants a ${dispatchSummary(dispatch)}.${near} Open the app and accept first to get their number.`;
  await Promise.all(
    agents.map(async (a) => {
      await sendPushToUser(a.user.id, { title: "Customer near you", body: text }, { type: "dispatch", dispatchRequestId }).catch(() => {});
      await notifyUser(a.user, text, "Customer near you").catch(() => {});
    }),
  );
}

const BATCH_TIMEOUT_MS = 60_000;
// Only searches that rang recently are moved along, so an old stuck request never wakes up and messages anyone.
export const DISPATCH_LIVE_MS = 30 * 60 * 1000;

// One minute to accept, then the next partners. The timer needs no Redis; the polls below are the safety net
// when the server restarted meanwhile.
function scheduleBatchTimeout(dispatchRequestId: string, batch: number) {
  setTimeout(() => {
    advanceDispatchBatch(dispatchRequestId, batch).catch((e) => console.error("dispatch escalation failed", e));
  }, BATCH_TIMEOUT_MS + 500).unref?.();
}

let lastAdvance = 0;
/** Moves along every search whose minute is over (at most every 10 seconds). */
export async function advanceDueDispatches() {
  const now = Date.now();
  if (now - lastAdvance < 10_000) return;
  lastAdvance = now;
  const due = await prisma.dispatchRequest.findMany({
    where: { status: "SEARCHING", batchStartedAt: { lte: new Date(now - BATCH_TIMEOUT_MS), gte: new Date(now - DISPATCH_LIVE_MS) } },
    select: { id: true, currentBatch: true },
    take: 50,
  });
  for (const d of due) await advanceDispatchBatch(d.id, d.currentBatch).catch(() => {});
}

// No-ops if the search already ended or this batch was already moved on.
export async function advanceDispatchBatch(dispatchRequestId: string, batch: number) {
  const dispatch = await prisma.dispatchRequest.findUnique({ where: { id: dispatchRequestId } });
  if (!dispatch) return;
  // Claim the step first: the timer and several polls may arrive together and partners must not be rung twice.
  const claim = await prisma.dispatchRequest.updateMany({
    where: { id: dispatchRequestId, status: "SEARCHING", currentBatch: batch },
    data: { currentBatch: batch + 1, batchStartedAt: new Date() },
  });
  if (claim.count === 0) return;

  const nextBatch = batch + 1;
  // Batch 0 waited for the morning: it starts at the radius the customer chose.
  const widerKm = batch === 0 ? dispatch.currentRadiusKm : nextRungKm(dispatch.currentRadiusKm) ?? dispatch.currentRadiusKm;

  await dispatchBatch(
    dispatchRequestId,
    dispatch.latitude,
    dispatch.longitude,
    nextBatch,
    widerKm
  );
}

async function expireDispatch(dispatchRequestId: string) {
  const dispatch = await prisma.dispatchRequest.update({
    where: { id: dispatchRequestId },
    data: { status: "EXPIRED" },
    include: { buyer: { select: { id: true, phone: true, email: true, name: true } } },
  });
  emitToDispatch(dispatchRequestId, "dispatch:expired", {});
  await notifyUser(
    dispatch.buyer,
    "No property or channel partner was available nearby right now. Your requirement is saved on our watch-list and we will message you as soon as a match is listed.",
    "Requirement saved"
  );
  await createWatchRequirement({
    buyerId: dispatch.buyerId,
    purpose: dispatch.purpose === "BUY" ? "BUY" : "RENT",
    bhk: dispatch.bhk,
    budgetMin: dispatch.budgetMin,
    budgetMax: dispatch.budgetMax,
    societyName: dispatch.societyName,
    latitude: dispatch.latitude,
    longitude: dispatch.longitude,
    radiusKm: dispatch.selectedRadiusKm,
  }).catch(() => {});
}

// First agent to accept wins — §3.5's core fairness rule. The status-guarded
// updateMany is the atomic claim: if two agents hit Accept within the same
// instant, only the first `UPDATE ... WHERE status = 'SEARCHING'` actually
// matches a row, so a race can't double-book the lead.
export async function acceptDispatch(dispatchRequestId: string, agentProfileId: string) {
  const notified = await prisma.dispatchNotification.findUnique({
    where: { dispatchRequestId_agentId: { dispatchRequestId, agentId: agentProfileId } },
  });
  if (!notified || notified.batch === EXCLUDED_BATCH) throw new DispatchServiceError("notNotified");

  // §3.1: an agent demoted after a failed Prime renewal can't accept leads
  // they were notified about before losing Prime — the batch simply times
  // out and cascades to the next agent, same as if they'd never responded.
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId } });
  if (!agent?.primeStatus) throw new DispatchServiceError("notPrime");

  const claim = await prisma.dispatchRequest.updateMany({
    where: { id: dispatchRequestId, status: "SEARCHING" },
    data: { status: "MATCHED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  if (claim.count === 0) throw new DispatchServiceError("alreadyMatched");

  const dispatch = await prisma.dispatchRequest.findUniqueOrThrow({
    where: { id: dispatchRequestId },
    include: {
      buyer: { select: { id: true, phone: true, email: true, name: true } },
      acceptedAgent: { include: { user: { select: { id: true, phone: true, email: true } } } },
    },
  });

  // Free no-show-escalation dispatches (§3.7, agentSplit: 0 — see
  // createFreeDispatchForEscalation) don't credit anything: there's no new
  // charge behind them, just a re-match of an engagement the customer
  // already paid for once.
  if (dispatch.agentSplit > 0 && (await canAutoCredit("UNLOCK_SPLIT", agentProfileId))) {
    await prisma.$transaction([
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: agentProfileId,
          // Same revenue line as the listing unlock (§3.17 has one
          // "customer unlock pass" line, not a separate dispatch fee).
          type: "UNLOCK_SPLIT",
          amount: dispatch.agentSplit,
          refId: dispatchRequestId,
          note: `50% of ₹${dispatch.amount} dispatch match`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: agentProfileId },
        data: { walletBalance: { increment: dispatch.agentSplit } },
      }),
    ]);
  }

  const otherAgentIds = (
    await prisma.dispatchNotification.findMany({
      where: { dispatchRequestId, agentId: { not: agentProfileId } },
      select: { agentId: true },
    })
  ).map((n) => n.agentId);
  for (const otherAgentId of otherAgentIds) {
    emitToAgent(otherAgentId, "dispatch:cancelled", { dispatchRequestId });
  }
  void stopBuzzer([agentProfileId, ...otherAgentIds], dispatchRequestId).catch(() => {});

  emitToDispatch(dispatchRequestId, "dispatch:matched", {
    agentCode: dispatch.acceptedAgent!.agentCode,
    shopName: dispatch.acceptedAgent!.shopName,
    shopDistance:
      Math.round(
        haversineIfPossible(dispatch.latitude, dispatch.longitude, dispatch.acceptedAgent) * 10
      ) / 10,
  });

  await notifyUser(
    dispatch.buyer,
    `Channel Partner ${dispatch.acceptedAgent!.agentCode} accepted your request. Check your dispatch status for their contact details.`,
    "Channel Partner matched"
  );
  await notifyUser(
    dispatch.acceptedAgent!.user,
    dispatch.agentSplit > 0
      ? `You accepted a new customer lead. ₹${dispatch.agentSplit} has been credited to your wallet — check your dashboard for their number.`
      : `You accepted a re-matched customer lead — check your dashboard for their number.`,
    "Lead accepted"
  );

  return dispatch;
}

function haversineIfPossible(
  lat: number,
  lng: number,
  agent: { shopLatitude: number | null; shopLongitude: number | null } | null
) {
  if (!agent?.shopLatitude || !agent.shopLongitude) return 0;
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(agent.shopLatitude - lat);
  const dLon = toRad(agent.shopLongitude - lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLon / 2) ** 2 * Math.cos(toRad(lat)) * Math.cos(toRad(agent.shopLatitude));
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * The buyer asks for another partner after one accepted: the request goes back to SEARCHING from the first batch.
 * The partner who was changed is never rung for it again. The first partner has already been paid their share, so the
 * new match pays nothing more.
 */
export async function restartDispatchWithoutAgent(dispatchRequestId: string, buyerId: string, agentId: string) {
  const dispatch = await prisma.dispatchRequest.findFirst({
    where: { id: dispatchRequestId, buyerId, status: "MATCHED", acceptedByAgentId: agentId },
  });
  if (!dispatch) throw new DispatchServiceError("cannotChange");
  const claim = await prisma.dispatchRequest.updateMany({
    where: { id: dispatchRequestId, status: "MATCHED", acceptedByAgentId: agentId },
    data: {
      status: "SEARCHING",
      acceptedByAgentId: null,
      acceptedAt: null,
      agentSplit: 0,
      currentBatch: 1,
      currentRadiusKm: dispatch.selectedRadiusKm,
      batchStartedAt: new Date(),
    },
  });
  if (claim.count === 0) throw new DispatchServiceError("cannotChange");
  // Partners who were rung before may be rung again, except the one who was changed.
  await prisma.dispatchNotification.deleteMany({ where: { dispatchRequestId, agentId: { not: agentId } } });
  await prisma.dispatchNotification.updateMany({ where: { dispatchRequestId, agentId }, data: { batch: EXCLUDED_BATCH } });
  emitToDispatch(dispatchRequestId, "dispatch:rematch", {});
  await startCascade(dispatchRequestId, dispatch.latitude, dispatch.longitude, dispatch.selectedRadiusKm);
  return dispatch;
}

export async function cancelDispatch(dispatchRequestId: string, buyerId: string) {
  const result = await prisma.dispatchRequest.updateMany({
    where: { id: dispatchRequestId, buyerId, status: "SEARCHING" },
    data: { status: "CANCELLED" },
  });
  if (result.count === 0) throw new DispatchServiceError("cannotCancel");
  emitToDispatch(dispatchRequestId, "dispatch:cancelled", {});
}

export async function getDispatchStatus(dispatchRequestId: string) {
  return prisma.dispatchRequest.findUnique({
    where: { id: dispatchRequestId },
    include: {
      acceptedAgent: { select: { agentCode: true, shopName: true, user: { select: { phone: true } } } },
    },
  });
}

// Agent dashboard's initial load (Socket.io covers live pushes after that) —
// every SEARCHING dispatch this agent is still an active candidate for.
export async function getActiveDispatchesForAgent(agentProfileId: string) {
  const notifications = await prisma.dispatchNotification.findMany({
    where: { agentId: agentProfileId, batch: { not: EXCLUDED_BATCH }, dispatchRequest: { status: "SEARCHING" } },
    include: { dispatchRequest: true },
    orderBy: { createdAt: "desc" },
  });
  return notifications.map((n) => n.dispatchRequest);
}

export async function getDispatchWithBuyerContact(dispatchRequestId: string, agentProfileId: string) {
  const dispatch = await prisma.dispatchRequest.findUnique({
    where: { id: dispatchRequestId },
    include: { buyer: { select: { id: true, name: true, phone: true, email: true } } },
  });
  if (!dispatch || dispatch.acceptedByAgentId !== agentProfileId) {
    throw new DispatchServiceError("notFound");
  }
  return dispatch;
}

// --- Buy requirement: no payment, straight to the company desk (never buzzes a partner) ---

const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const pick = (v: unknown, allowed: string[]) => (typeof v === "string" && allowed.includes(v) ? v : "");

export type BuyRequirementInput = {
  buyerId: string;
  name?: unknown; city?: unknown; locality?: unknown; society?: unknown;
  propertyType?: unknown; bhk?: unknown; budgetMin?: unknown; budgetMax?: unknown; budgetLabel?: unknown;
  size?: unknown; buyingFor?: unknown; timeline?: unknown; loan?: unknown; furnishing?: unknown;
  parking?: unknown; contactTime?: unknown; notes?: unknown;
  latitude?: unknown; longitude?: unknown;
  /** COMPANY: staff posted it for a client; the client's number is kept with the requirement. */
  source?: "CLIENT" | "COMPANY"; phone?: unknown;
};

/** Refuses an unusable or one-too-many requirement. Also used before the payment, so nobody pays for a refusal. */
export async function assertBuyRequirement(input: BuyRequirementInput) {
  if (!clean(input.name, 80)) throw new DispatchServiceError("nameRequired");
  if (!clean(input.city, 80)) throw new DispatchServiceError("cityRequired");
  // A few a day is plenty: stops the same person flooding the desk.
  const today = await prisma.dispatchRequest.count({ where: { buyerId: input.buyerId, purpose: "BUY", createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } } });
  if (today >= 5 && input.source !== "COMPANY") throw new DispatchServiceError("buyRequirementLimit");
}

/**
 * The customer's whole Buy requirement is saved for the company's Buy desk, never with a partner buzz.
 * `payment` is the fee already taken for it (all of it the company's).
 */
export async function createBuyRequirement(input: BuyRequirementInput, payment?: { amount: number; orderId: string }) {
  // Once paid, the requirement is always saved: the checks ran before the money was taken.
  if (!payment) await assertBuyRequirement(input);
  const city = clean(input.city, 80);
  const locality = clean(input.locality, 120);
  const name = clean(input.name, 80);

  const num = (v: unknown) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  const budgetMin = num(input.budgetMin);
  const budgetMax = num(input.budgetMax);
  const bhk = num(input.bhk);
  const details = {
    name,
    city,
    locality,
    society: clean(input.society, 120),
    size: clean(input.size, 60),
    buyingFor: pick(input.buyingFor, ["SELF_USE", "INVESTMENT"]),
    timeline: pick(input.timeline, ["IMMEDIATE", "1_MONTH", "3_MONTHS", "6_MONTHS", "EXPLORING"]),
    loan: pick(input.loan, ["YES", "NO"]),
    furnishing: pick(input.furnishing, ["ANY", "FURNISHED", "SEMI_FURNISHED", "UNFURNISHED"]),
    parking: pick(input.parking, ["YES", "NO"]),
    contactTime: pick(input.contactTime, ["MORNING", "AFTERNOON", "EVENING", "ANYTIME"]),
    notes: clean(input.notes, 1000),
    source: input.source === "COMPANY" ? "COMPANY" : "CLIENT",
    // Staff post the client's number; a customer signed in by email has none on the account and types one.
    phone: clean(input.phone, 20),
    propertyType: clean(input.propertyType, 30),
    budgetLabel: clean(input.budgetLabel, 80),
  };

  const dispatch = await prisma.dispatchRequest.create({
    data: {
      buyerId: input.buyerId,
      latitude: num(input.latitude) ?? 0,
      longitude: num(input.longitude) ?? 0,
      amount: payment?.amount ?? 0,
      agentSplit: 0,
      companySplit: payment?.amount ?? 0,
      razorpayOrderId: payment?.orderId,
      purpose: "BUY",
      status: "COMPANY",
      societyName: [details.society, locality, city].filter(Boolean).join(", "),
      propertyType: clean(input.propertyType, 30) || null,
      bhk,
      budgetMin: dbBudget(budgetMin),
      budgetMax: dbBudget(budgetMax),
      budgetLabel: clean(input.budgetLabel, 80) || null,
      highPriority: (budgetMax ?? budgetMin ?? 0) >= HIGH_PRIORITY_BUDGET,
      requirementDetails: details,
    },
    include: { buyer: { select: { id: true, name: true, phone: true, email: true } } },
  });

  // Looked up after saving, so a slow map never holds back a paid requirement. The partners' board matches by distance with it.
  void geocodeWithFallback([locality, city])
    .catch(() => null)
    .then(async (at) => {
      if (at) await prisma.dispatchRequest.update({ where: { id: dispatch.id }, data: { areaLatitude: at.latitude, areaLongitude: at.longitude } });
      await tellBoardPartners(city, at, requirementRows(dispatch));
    })
    .catch((e) => console.error("requirement alert failed", e));

  if (input.source === "COMPANY") return dispatch;
  await tellAdmins("New Buy requirement", `${name || dispatch.buyer.name} wants to buy in ${[locality, city].filter(Boolean).join(", ")}.`, "/admin/buy-leads");
  await notifyUser(
    dispatch.buyer,
    "Thank you for sharing your Buy requirement. Our team will contact you within 24 to 48 hours with the best verified options.",
    "We have your Buy requirement",
  ).catch(() => {});
  return dispatch;
}


/** The partners whose board shows this requirement get one ordinary notification. */
async function tellBoardPartners(city: string, area: { latitude: number; longitude: number } | null, rows: DetailRow[]) {
  const near = area ? await findNearbyAgentsAround([area], BOARD_KM, 50) : [];
  const partners = await prisma.agentProfile.findMany({
    where: { status: "APPROVED", primeStatus: true, OR: [{ id: { in: near.map((n) => n.agentProfileId) } }, { city: { contains: city } }] },
    select: { id: true, userId: true },
    take: 100,
  });
  const text = Object.fromEntries(rows);
  const body = `${text["Looking for"]} in ${text["Where"]}${text["Budget"] ? `, ${text["Budget"]}` : ""}. The first partner to take the client gets the number.`;
  await Promise.all(partners.map((p) => tellPartner(p, "New client requirement", body, "/agent/requirements", { type: "requirement" })));
}

// --- Requirement board: every open Buy requirement (client or company) is visible to partners nearby ---

const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const mentions = (a?: string | null, b?: string | null) => !!a && !!b && (a.toLowerCase().includes(b.trim().toLowerCase()) || b.toLowerCase().includes(a.trim().toLowerCase()));

type ReqDetails = Record<string, string | undefined>;
const BOARD_KM = 25;
const asDetails = (j: unknown): ReqDetails => (j && typeof j === "object" ? (j as ReqDetails) : {});

/** Open requirements in the partner's city (or within 25 km of them), the same area first. */
export async function requirementBoardFor(agentProfileId: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { city: true, ...PLACE_SELECT } });
  if (!agent) return [];
  const places = agentPlaces(agent);
  const rows = await prisma.dispatchRequest.findMany({
    where: { purpose: "BUY", status: "COMPANY", acceptedByAgentId: null, requirementDetails: { not: Prisma.DbNull } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, createdAt: true, purpose: true, propertyType: true, bhk: true, budgetLabel: true, highPriority: true, requirementDetails: true, areaLatitude: true, areaLongitude: true },
  });
  const out = rows
    .map((r) => {
      const d = asDetails(r.requirementDetails);
      const distanceKm = r.areaLatitude != null && r.areaLongitude != null ? nearestKm({ latitude: r.areaLatitude, longitude: r.areaLongitude }, places) : null;
      const inCity = same(agent.city, d.city) || mentions(agent.city, d.city);
      const near = distanceKm != null && distanceKm <= BOARD_KM;
      if (!inCity && !near) return null;
      const sameArea = distanceKm != null && distanceKm <= 5;
      return {
        ...needOf(r),
        // Each answer on its own too: app versions before 2027 build their card from these.
        id: r.id, createdAt: r.createdAt, source: d.source === "COMPANY" ? "COMPANY" : "CLIENT",
        city: d.city ?? "", locality: d.locality ?? "", society: d.society ?? "", propertyType: r.propertyType, bhk: r.bhk, budget: r.budgetLabel ?? "",
        size: d.size ?? "", buyingFor: d.buyingFor ?? "", timeline: d.timeline ?? "", loan: d.loan ?? "", furnishing: d.furnishing ?? "", parking: d.parking ?? "", notes: d.notes ?? "",
        highPriority: r.highPriority, distanceKm, sameArea,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);
  return out.sort((a, b) => Number(b.sameArea) - Number(a.sameArea) || b.createdAt.getTime() - a.createdAt.getTime());
}

/** What a card shows: a heading, the place, and every answer the client gave. */
function needOf(r: Parameters<typeof requirementRows>[0]) {
  const [[, title], ...rest] = requirementRows(r);
  return { title, where: rest.find(([k]) => k === "Where")?.[1] ?? "", rows: rest.filter(([k]) => k !== "Where") };
}

/** The person to call. Staff post for a client from their own account, so the client's number is in the details. */
function clientOf(d: ReqDetails, buyer: { name: string; phone: string | null }) {
  return { clientName: d.name || buyer.name || "Client", clientPhone: (d.source === "COMPANY" ? d.phone : buyer.phone || d.phone) || null };
}

/** The clients this partner took from the board, newest first: their number stays here after "I can fulfil this". */
export async function takenRequirements(agentProfileId: string) {
  const rows = await prisma.dispatchRequest.findMany({
    where: { purpose: "BUY", status: "MATCHED", acceptedByAgentId: agentProfileId, requirementDetails: { not: Prisma.DbNull } },
    orderBy: { acceptedAt: "desc" },
    take: 50,
    select: { id: true, acceptedAt: true, purpose: true, propertyType: true, bhk: true, budgetLabel: true, requirementDetails: true, buyer: { select: { name: true, phone: true } } },
  });
  return rows.map((r) => ({ id: r.id, propertyType: r.propertyType, bhk: r.bhk, budget: r.budgetLabel ?? "", takenAt: r.acceptedAt, ...needOf(r), ...clientOf(asDetails(r.requirementDetails), r.buyer) }));
}

/** "I can fulfil this": the first partner to tap gets the client's contact and the requirement closes for everyone else. */
export async function fulfilRequirement(id: string, agentProfileId: string) {
  const dispatch = await prisma.dispatchRequest.findFirst({
    where: { id, purpose: "BUY", requirementDetails: { not: Prisma.DbNull } },
    include: { buyer: { select: { id: true, name: true, phone: true, email: true } } },
  });
  if (!dispatch) throw new DispatchServiceError("notFound");
  const claimed = await prisma.dispatchRequest.updateMany({
    where: { id, status: "COMPANY", acceptedByAgentId: null },
    data: { status: "MATCHED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  if (claimed.count === 0) throw new DispatchServiceError("alreadyTaken");
  const d = asDetails(dispatch.requirementDetails);
  const company = d.source === "COMPANY";
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { agentCode: true, shopName: true, user: { select: { id: true, name: true, phone: true, email: true } } } });
  if (!company && agent) {
    await notifyUser(
      dispatch.buyer,
      `Good news: a verified partner (${agent.user.name ?? agent.agentCode}${agent.user.phone ? `, ${agent.user.phone}` : ""}) can fulfil your Buy requirement and will call you shortly.`,
      "Your Buy requirement is being fulfilled",
    ).catch(() => {});
  }
  return { ...clientOf(d, dispatch.buyer), city: d.city ?? "", locality: d.locality ?? "" };
}

/** What the customer sees for each requirement they posted. */
export async function myRequirements(buyerId: string) {
  const rows = await prisma.dispatchRequest.findMany({
    where: { buyerId, purpose: { in: ["BUY", "RENT"] }, requirementDetails: { not: Prisma.DbNull } },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { acceptedAgent: { select: { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } } },
  });
  return rows.map((r) => {
    const d = asDetails(r.requirementDetails);
    return {
      ...needOf(r),
      id: r.id, createdAt: r.createdAt, purpose: r.purpose, city: d.city ?? "", locality: d.locality ?? "", propertyType: r.propertyType, budget: r.budgetLabel ?? "",
      fulfilled: r.status === "MATCHED",
      partnerName: r.acceptedAgent?.user.name ?? r.acceptedAgent?.agentCode ?? null,
      partnerPhone: r.acceptedAgent?.user.phone ?? null,
    };
  });
}
