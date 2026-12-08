import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { visibleToAgentWhere, parseOwnerDetails, ownerAsk, advanceListingRequestsThrottled } from "@/lib/listingRequest";
import { agentPoint, nearestKm } from "@/lib/agentGeo";
import { visibleInterestsForAgent } from "@/lib/buyerInterest";
import { advanceDueDispatches, dispatchSummary, DISPATCH_LIVE_MS } from "@/lib/dispatch";

const FRESH_MS = 10 * 60 * 1000;

// Polled by the buzzer in the partner panel: requests that were alerted to this
// partner and are still waiting for someone to accept. No owner contact is
// revealed here — only the accepting partner gets that.
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, primeStatus: true, shopLatitude: true, shopLongitude: true, user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } } } });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) return NextResponse.json({ pending: [], interests: [], dispatches: [] });

  await advanceListingRequestsThrottled().catch(() => 0);
  const rows = await prisma.listingRequest.findMany({
    where: visibleToAgentWhere(agent.id),
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, purpose: true, propertyType: true, societyName: true, bhk: true, areaSqft: true, landSize: true, expectedPrice: true, agentSplit: true, city: true, locality: true, plan: true, createdAt: true, buzzCount: true, latitude: true, longitude: true, ownerLatitude: true, ownerLongitude: true, detailsJson: true, buzzRadiusKm: true, lastBuzzAt: true },
  });
  const here = agentPoint(agent);
  const pending = rows.map((r) => {
    const d = parseOwnerDetails(r);
    const distanceKm = nearestKm(here, [r, { latitude: r.ownerLatitude, longitude: r.ownerLongitude }]);
    return {
      id: r.id, purpose: r.purpose, propertyType: r.propertyType, ask: ownerAsk(r), agentSplit: r.agentSplit, city: r.city, locality: r.locality, plan: r.plan, createdAt: r.createdAt, buzzCount: r.buzzCount,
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
    where: { agentId: agent.id, dispatchRequest: { status: "SEARCHING", batchStartedAt: { gte: new Date(Date.now() - DISPATCH_LIVE_MS) } } },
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
  return NextResponse.json({ pending, interests, dispatches });
}
