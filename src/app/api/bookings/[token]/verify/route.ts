import { NextResponse } from "next/server";
import { BookingError, confirmBooking } from "@/lib/booking";

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const b = await request.json().catch(() => null);
  try {
    await confirmBooking(token, {
      orderId: b?.razorpayOrderId,
      paymentId: b?.razorpayPaymentId,
      signature: b?.razorpaySignature,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
