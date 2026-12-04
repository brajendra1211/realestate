import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getListingBySlug } from "@/lib/listing";
import { BuyerInterestError, buzzStatusFor, ringListingBuzzer } from "@/lib/buyerInterest";

// The Buzzer button under a property (app): a buyer who unlocked it, or the owner who listed it, rings the listing's
// partner first, then partners within 5 / 10 / 15 km and finally everyone — one step a minute.
export async function POST(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session || (session.user.role !== "BUYER" && session.user.role !== "OWNER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { slug } = await context.params;
  const listing = await getListingBySlug(slug);
  if (!listing) return NextResponse.json({ error: "notFound" }, { status: 404 });

  try {
    await ringListingBuzzer({ id: session.user.id, role: session.user.role }, listing.id);
    return NextResponse.json({ ok: true, buzz: await buzzStatusFor(session.user.id, listing.id) });
  } catch (e) {
    if (e instanceof BuyerInterestError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
