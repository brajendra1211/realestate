import { NextResponse } from "next/server";
import { getBookingByToken } from "@/lib/booking";

// Public: whoever holds the link sees what they are about to pay for.
export async function GET(_r: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const b = await getBookingByToken(token);
  if (!b) return NextResponse.json({ error: "notFound" }, { status: 404 });
  return NextResponse.json({
    title: b.agentListing.title,
    city: b.agentListing.masterProperty.city,
    locality: b.agentListing.masterProperty.locality,
    listingType: b.agentListing.listingType,
    price: b.listingPrice,
    percent: b.percent,
    amount: b.amount,
    status: b.status,
    buyerName: b.buyerName,
    image: b.agentListing.images[0]?.url ?? null,
  });
}
