import { dbBudget } from "@/lib/dbBudget";
import { createWatchRequirement } from "@/lib/watchlist";
import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { findNearbyAgents, mergeNearby } from "@/lib/agentGeo";
import { geocodeLocation } from "@/lib/geocode";
import { findAssignedAgentsForLocation } from "@/lib/areaRouting";
import { emitToAgent, emitToDispatch } from "@/lib/socket";
import { filterAgentsByAlert } from "@/lib/agentAlerts";
import { sendPushToUser } from "@/lib/push";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { computeSplit } from "@/lib/commission";
import { haversineDistanceKm } from "@/lib/geo";
import { getSiteSettings } from "@/lib/site-settings";

export class DispatchServiceError extends Error {}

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
    where: { buyerId, amount: { gt: 0 }, createdAt: { gte: new Date(now - WEEK_MS) } },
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
  buzzerOutOfArea: "The buzzer only works within 5 km of the area where you first searched.",
};

// The dispatch trigger reuses the exact ₹100 unlock-pass payment/split —
// docs/platform-requirements.md §3.17's monetization table has only one
// "₹100 unlock pass" revenue line, not a second one for dispatch, so this
// mirrors src/lib/unlock.ts's createUnlockOrder/verifyAndUnlockListing shape
// rather than inventing a separate charge.
export async function createDispatchOrder(input: CreateDispatchInput) {
  await assertBuzzerAllowed(input.buyerId, input.latitude, input.longitude);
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
  overrides?: { amount: number; agentSplit: number; companySplit: number; excludeAgentIds?: string[] }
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
    },
    include: { buyer: { select: { name: true, phone: true, email: true } } },
  });

  if (isBuy) {
    await notifyUser(
      dispatch.buyer,
      "Thank you for submitting your BUY requirement. Your lead has been assigned to our Headquarters Deal Team. Our Property Expert will call you shortly with the best verified options.",
      "Your BUY requirement is registered"
    );
    return dispatch;
  }

  await dispatchBatch(
    dispatch.id,
    input.latitude,
    input.longitude,
    1,
    radiusKm,
    overrides?.excludeAgentIds ?? []
  );
  return dispatch;
}

// §3.7's no-show escalation: "customer can escalate to customer care, who
// broadcasts to 5-10 new nearby agents using the customer's existing unique
// booking code." Reuses the exact same cascade engine as a paid dispatch
// (findNearbyAgents, batch/radius widening, Socket.io push, BullMQ
// timeout) — the only difference is amount: 0 (no new ₹100 charge; the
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
    { amount: 0, agentSplit: 0, companySplit: 0, excludeAgentIds: [excludeAgentId] }
  );
}

// Notifies the next 5-10 nearest not-yet-notified Prime agents, pushes a
// live update to the customer's radar screen, and arms the 1-minute
// batch-timeout job — §3.5's "radar-style live UI" + cascade mechanics.
async function dispatchBatch(
  dispatchRequestId: string,
  latitude: number,
  longitude: number,
  batch: number,
  radiusKm: number,
  extraExcludeAgentIds: string[] = []
) {
  const alreadyNotified = await prisma.dispatchNotification.findMany({
    where: { dispatchRequestId },
    select: { agentId: true },
  });
  const excludeAgentIds = [...alreadyNotified.map((n) => n.agentId), ...extraExcludeAgentIds];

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
      return dispatchBatch(dispatchRequestId, latitude, longitude, batch + 1, widerKm, extraExcludeAgentIds);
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
  const widerKm = nextRungKm(dispatch.currentRadiusKm) ?? dispatch.currentRadiusKm;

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
    include: { buyer: { select: { phone: true, email: true, name: true } } },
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
  if (!notified) throw new DispatchServiceError("notNotified");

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
      buyer: { select: { phone: true, email: true, name: true } },
      acceptedAgent: { include: { user: { select: { phone: true, email: true } } } },
    },
  });

  // Free no-show-escalation dispatches (§3.7, agentSplit: 0 — see
  // createFreeDispatchForEscalation) don't credit anything: there's no new
  // ₹100 charge behind them, just a re-match of an engagement the customer
  // already paid for once.
  if (dispatch.agentSplit > 0 && (await canAutoCredit("UNLOCK_SPLIT", agentProfileId))) {
    await prisma.$transaction([
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: agentProfileId,
          // Same revenue line as the ₹100 listing unlock (§3.17 has one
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
  emitToDispatch(dispatchRequestId, "dispatch:rematch", {});
  await dispatchBatch(dispatchRequestId, dispatch.latitude, dispatch.longitude, 1, dispatch.selectedRadiusKm);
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
    where: { agentId: agentProfileId, dispatchRequest: { status: "SEARCHING" } },
    include: { dispatchRequest: true },
    orderBy: { createdAt: "desc" },
  });
  return notifications.map((n) => n.dispatchRequest);
}

export async function getDispatchWithBuyerContact(dispatchRequestId: string, agentProfileId: string) {
  const dispatch = await prisma.dispatchRequest.findUnique({
    where: { id: dispatchRequestId },
    include: { buyer: { select: { name: true, phone: true, email: true } } },
  });
  if (!dispatch || dispatch.acceptedByAgentId !== agentProfileId) {
    throw new DispatchServiceError("notFound");
  }
  return dispatch;
}
