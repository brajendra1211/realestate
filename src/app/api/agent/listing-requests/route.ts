import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { visibleToAgentWhere, parseOwnerDetails, ownerAsk, advanceListingRequestsThrottled } from "@/lib/listingRequest";
import { agentPoint, nearestKm } from "@/lib/agentGeo";
import { visibleInterestsForAgent } from "@/lib/buyerInterest";
import { advanceDueDispatches, dispatchSummary, DISPATCH_LIVE_MS, EXCLUDED_BATCH } from "@/lib/dispatch";

const FRESH_MS = 10 * 60 * 1000;
const MISSED_GAP_MS = 3 * 60 * 1000;
const MISSED_LOOKBACK_MS = 24 * 60 * 60 * 1000;

// Polled by the buzzer in the partner panel: requests that were alerted to this
// partner and are still waiting for someone to accept. No owner contact is
// revealed here — only the accepting partner gets that.
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, primeStatus: true, buzzerAlerts: true, shopLatitude: true, shopLongitude: true, user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } } } });
  // Buzzer alerts off: nothing to ring or pop up. Buyers still wait in Buyer Leads.
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus || !agent.buzzerAlerts) return NextResponse.json({ pending: [], interests: [], dispatches: [] });

  // "While your internet was off": this poll runs every few seconds while the app is open, so a long gap since the
  // last one means the partner was offline. Count the leads that rang for them in that gap; nothing else is shared.
  const nowAt = new Date();
  const prev = await prisma.agentProfile.findUnique({ where: { id: agent.id }, select: { lastSeenAt: true } });
  await prisma.agentProfile.update({ where: { id: agent.id }, data: { lastSeenAt: nowAt } }).catch(() => {});
  let missed: { count: number; since: Date } | null = null;
  if (prev?.lastSeenAt && nowAt.getTime() - prev.lastSeenAt.getTime() >= MISSED_GAP_MS) {
    const since = new Date(Math.max(prev.lastSeenAt.getTime(), nowAt.getTime() - MISSED_LOOKBACK_MS));
    const [a, b, c] = await Promise.all([
      prisma.listingRequest.count({ where: { alertedAgentIds: { contains: agent.id }, createdAt: { gte: since } } }),
      prisma.buyerInterest.count({ where: { notifiedAgentIds: { contains: agent.id }, cycleStartedAt: { gte: since } } }),
      prisma.dispatchNotification.count({ where: { agentId: agent.id, batch: { not: EXCLUDED_BATCH }, createdAt: { gte: since } } }),
    ]).catch(() => [0, 0, 0]);
    if (a + b + c > 0) missed = { count: a + b + c, since };
  }

  await advanceListingRequestsThrottled().catch(() => 0);
  const rows = await prisma.listingRequest.findMany({
    where: visibleToAgentWhere(agent.id),
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, purpose: true, propertyType: true, societyName: true, bhk: true, areaSqft: true, landSize: true, expectedPrice: true, agentSplit: true, city: true, locality: true, plan: true, createdAt: true, buzzCount: true, latitude: true, longitude: true, ownerLatitude: true, ownerLongitude: true, detailsJson: true, buzzRadiusKm: true, lastBuzzAt: true, searchStartedAt: true },
  });
  const here = agentPoint(agent);
  const pending = rows.map((r) => {
    const d = parseOwnerDetails(r);
    const distanceKm = nearestKm(here, [r, { latitude: r.ownerLatitude, longitude: r.ownerLongitude }]);
    return {
      id: r.id, purpose: r.purpose, propertyType: r.propertyType, ask: ownerAsk(r), agentSplit: r.agentSplit, city: r.city, locality: r.locality, plan: r.plan, createdAt: r.createdAt, buzzCount: r.buzzCount, searchStartedAt: r.searchStartedAt,
      distanceKm,
      // Buzzed moments ago: ring even if the partner has only just opened the app.
      fresh: r.lastBuzzAt != null && Date.now() - r.lastBuzzAt.getTime() < FRESH_MS,
      mapUrl: r.latitude != null && r.longitude != null ? `https://www.google.com/maps?q=${r.latitude},${r.longitude}` : null,
      property: d ? { title: d.title, type: d.propertyType, bedrooms: d.bedrooms ?? null, areaSqft: d.areaSqft ?? null, rent: d.price, photo: d.images[0] ?? null, photos: d.images.length } : null,
    };
  });
  const interests = (await visibleInterestsForAgent(agent.id)).map((i) => ({
    ...i,
    fresh: Date.now() - i.cycleStartedAt.getTime() < FRESH_MS,
  }));
  // Customers asking for a partner near them right now ("Find me a channel partner").
  await advanceDueDispatches().catch(() => {});
  const notified = await prisma.dispatchNotification.findMany({
    where: { agentId: agent.id, batch: { not: EXCLUDED_BATCH }, dispatchRequest: { status: "SEARCHING", batchStartedAt: { gte: new Date(Date.now() - DISPATCH_LIVE_MS) } } },
    include: { dispatchRequest: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  const dispatches = notified.map((n) => {
    const d = n.dispatchRequest;
    return {
      id: d.id,
      summary: dispatchSummary(d),
      where: d.societyName ?? "",
      budget: d.budgetLabel ?? "",
      agentSplit: d.agentSplit,
      distanceKm: nearestKm(here, [d, { latitude: d.areaLatitude, longitude: d.areaLongitude }]),
      fresh: Date.now() - n.createdAt.getTime() < FRESH_MS,
    };
  });
  return NextResponse.json({ pending, interests, dispatches, missed });
}
