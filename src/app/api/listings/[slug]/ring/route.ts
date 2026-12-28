import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getListingBySlug } from "@/lib/listing";
import { BuyerInterestError, ringListingBuzzer } from "@/lib/buyerInterest";

// Older app versions still call this for their "Ring channel partner" button. It is the same buzzer as /buzz now.
export async function POST(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const listing = await getListingBySlug(slug);
  if (!listing) {
    return NextResponse.json({ error: "notFound" }, { status: 404 });
  }

  try {
    await ringListingBuzzer({ id: session.user.id, role: session.user.role }, listing.id);
    return NextResponse.json({ ok: true, ringsRemaining: 0 });
  } catch (e) {
    if (e instanceof BuyerInterestError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
