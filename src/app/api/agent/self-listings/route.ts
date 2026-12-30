import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { getSelfListingPlans, listSelfListings } from "@/lib/selfListing";

/** The partner's own Sell / Rent Out listings and the plans they can pay for. Created via POST /api/agent/listings. */
export async function GET() {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  const [rows, plans] = await Promise.all([listSelfListings(r.agent.id), getSelfListingPlans()]);
  return NextResponse.json({
    plans,
    listings: rows.map((l) => ({
      id: l.id,
      slug: l.slug,
      title: l.title,
      listingType: l.listingType,
      propertyType: l.propertyType,
      price: l.price,
      listingPlan: l.listingPlan,
      listingFee: l.listingFee,
      paid: l.paymentStatus === "PAID",
      expired: l.expired,
      renewable: l.due === "RENEWAL",
      due: l.due,
      statusInfo: l.statusInfo,
      liveUntil: l.listingExpiresAt,
      propertyCode: l.masterProperty.masterId,
      city: l.masterProperty.city,
      locality: l.masterProperty.locality,
      imageUrl: l.images[0]?.url ?? null,
      createdAt: l.createdAt,
    })),
  });
}
