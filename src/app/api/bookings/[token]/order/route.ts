import { NextResponse } from "next/server";
import { BookingError, createBookingOrder } from "@/lib/booking";
import { getRazorpayKeyId } from "@/lib/razorpay";

export async function POST(_r: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  try {
    const { order, booking } = await createBookingOrder(token);
    return NextResponse.json({ keyId: getRazorpayKeyId(), order, buyerName: booking.buyerName, buyerPhone: booking.buyerPhone });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
