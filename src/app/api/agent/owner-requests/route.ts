import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAgentApi } from "@/lib/agentApi";
import { listingStatus } from "@/lib/statusReason";
import { parseOwnerDetails, advanceListingRequests, ownerAsk } from "@/lib/listingRequest";

// Requests this partner accepted: owner contact, the property details to check, and whether it is verified.
export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  await advanceListingRequests().catch(() => 0);
  const rows = await prisma.listingRequest.findMany({
    where: { acceptedByAgentId: g.agent.id, status: { in: ["ACCEPTED", "LINK_SENT", "AWAITING_PAYMENT", "SUBMITTED"] } },
    orderBy: { acceptedAt: "desc" },
    take: 50,
    include: { agentListing: { select: { slug: true, selfListed: true, approvalStatus: true, isDelisted: true, listingExpiresAt: true, statusNote: true, isBooked: true } } },
  });
  return NextResponse.json({
    requests: rows.map((r) => {
      const d = parseOwnerDetails(r);
      return {
        id: r.id,
        status: r.status,
        purpose: r.purpose,
        propertyType: r.propertyType,
        ask: ownerAsk(r),
        bhk: r.bhk,
        areaSqft: r.areaSqft,
        societyName: r.societyName,
        landSize: r.landSize,
        expectedPrice: r.expectedPrice,
        formToken: r.formToken,
        verifiedAt: r.verifiedAt?.toISOString() ?? null,
        ownerName: r.ownerName,
        ownerPhone: r.ownerPhone,
        city: r.city,
        locality: r.locality,
        plan: r.plan,
        agentSplit: r.agentSplit,
        latitude: r.latitude,
        longitude: r.longitude,
        acceptedAt: r.acceptedAt?.toISOString() ?? null,
        listingSlug: r.agentListing?.slug ?? null,
        // How the listing made from this request is doing now.
        statusInfo: r.agentListing ? listingStatus(r.agentListing) : null,
        details: d
          ? {
              title: d.title,
              propertyType: d.propertyType,
              bedrooms: d.bedrooms ?? null,
              bathrooms: d.bathrooms ?? null,
              areaSqft: d.areaSqft ?? null,
              price: d.price,
              securityDeposit: d.securityDeposit ?? null,
              exactAddress: d.exactAddress,
              description: d.description,
              images: d.images,
            }
          : null,
      };
    }),
  });
}
