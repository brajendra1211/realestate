import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { ownerProperties, stepsJson } from "@/lib/journey";
import { isHeldForMorning } from "@/lib/listingRequest";
import { QUIET_HELD_TEXT } from "@/lib/quietHours";

// The signed-in owner's listing requests, for the app's "My property" screen.
export async function GET() {
  const session = await auth();
  if (!session || (session.user.role !== "OWNER" && session.user.role !== "BUYER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const list = await ownerProperties(session.user.id);
  return NextResponse.json({
    requests: list.map(({ request: r, partner, ...p }) => ({
      title: p.title,
      image: p.image,
      details: p.details,
      steps: stepsJson(p.steps),
      partnerCode: partner?.code ?? null,
      partnerShop: partner?.shopName ?? null,
      partnerSince: partner?.since?.toISOString() ?? null,
      payment: p.payment,
      id: r.id,
      status: r.status,
      statusLabel: p.statusLabel,
      purpose: r.purpose,
      plan: r.plan,
      amount: r.amount,
      city: r.city,
      locality: r.locality,
      formToken: r.formToken,
      statusToken: r.statusToken,
      buzzRadiusKm: r.buzzRadiusKm,
      note: isHeldForMorning(r) ? QUIET_HELD_TEXT : null,
      buzzCount: r.buzzCount,
      lastBuzzAt: r.lastBuzzAt?.toISOString() ?? null,
      detailsAt: r.detailsAt?.toISOString() ?? null,
      verifiedAt: r.verifiedAt?.toISOString() ?? null,
      acceptedAt: r.acceptedAt?.toISOString() ?? null,
      paidAt: r.paidAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      partnerName: partner?.name ?? null,
      partnerPhone: ["ACCEPTED", "LINK_SENT", "AWAITING_PAYMENT", "SUBMITTED"].includes(r.status) ? partner?.phone ?? null : null,
      listingSlug: r.agentListing?.approvalStatus === "APPROVED" ? r.agentListing.slug : null,
      listingTitle: r.agentListing?.title ?? null,
      propertyCode: r.agentListing?.masterProperty.masterId ?? null,
      views: r.agentListing?.viewCount ?? 0,
    })),
  });
}
