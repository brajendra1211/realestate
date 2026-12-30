import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { advanceListingRequests, getListingFee, isHeldForMorning, REQUEST_STATUS_LABEL } from "@/lib/listingRequest";
import { QUIET_HELD_TEXT } from "@/lib/quietHours";
import { ownerPayment } from "@/lib/planSummary";

// The signed-in owner's listing requests, for the app's "My property" screen.
export async function GET() {
  const session = await auth();
  if (!session || (session.user.role !== "OWNER" && session.user.role !== "BUYER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await advanceListingRequests().catch(() => 0);
  const rows = await prisma.listingRequest.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    include: { agentListing: { select: { slug: true, title: true, viewCount: true, approvalStatus: true, listingExpiresAt: true, isDelisted: true, statusNote: true, masterProperty: { select: { masterId: true } } } }, acceptedAgent: { select: { user: { select: { name: true, phone: true } } } } },
  });
  const { fee } = await getListingFee();
  return NextResponse.json({
    requests: rows.map((r) => ({
      payment: ownerPayment(r, fee),
      id: r.id,
      status: r.status,
      statusLabel:
        r.agentListing?.approvalStatus === "PENDING"
          ? "Paid. Our team is checking it and will list it"
          : r.agentListing?.approvalStatus === "REJECTED"
            ? r.agentListing.statusNote
              ? `Not listed. Reason: ${r.agentListing.statusNote}`
              : "Not listed. Our team will contact you"
            : REQUEST_STATUS_LABEL[r.status],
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
      partnerName: r.acceptedAgent?.user.name ?? null,
      partnerPhone: ["ACCEPTED", "LINK_SENT", "AWAITING_PAYMENT", "SUBMITTED"].includes(r.status) ? r.acceptedAgent?.user.phone ?? null : null,
      listingSlug: r.agentListing?.approvalStatus === "APPROVED" ? r.agentListing.slug : null,
      listingTitle: r.agentListing?.title ?? null,
      propertyCode: r.agentListing?.masterProperty.masterId ?? null,
      views: r.agentListing?.viewCount ?? 0,
    })),
  });
}
