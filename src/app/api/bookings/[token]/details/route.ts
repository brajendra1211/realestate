import { NextResponse } from "next/server";
import { BookingError, saveBuyerDetails } from "@/lib/booking";

// The buyer adds their city / email / visit time (and optionally their location) from the booking page.
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const b = await request.json().catch(() => null);
  try {
    await saveBuyerDetails(token, { city: b?.city, email: b?.email, altPhone: b?.altPhone, visit: b?.visit, latitude: b?.latitude, longitude: b?.longitude });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
