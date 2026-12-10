import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { BookingError, createSelfBooking } from "@/lib/booking";
import { generateQrDataUrl } from "@/lib/qr";

// A signed-in buyer books a property from the app: returns the pay link (the same booking page the partner's link opens).
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.role !== "BUYER") return NextResponse.json({ error: "Please sign in as a buyer to book." }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    const { booking, url } = await createSelfBooking({ buyerUserId: session.user.id, agentListingId: String(body?.listingId ?? "") });
    return NextResponse.json({ id: booking.id, token: booking.token, amount: booking.amount, url, qr: await generateQrDataUrl(url) });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
