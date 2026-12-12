import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { confirmSelfListingPayment, SelfListingError } from "@/lib/selfListing";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  try {
    const l = await confirmSelfListingPayment(r.agent.id, id, {
      razorpayOrderId: body?.razorpayOrderId,
      razorpayPaymentId: body?.razorpayPaymentId,
      razorpaySignature: body?.razorpaySignature,
    });
    return NextResponse.json({ ok: true, slug: l?.slug });
  } catch (e) {
    return fail(e instanceof SelfListingError ? e : null, "Payment could not be confirmed.");
  }
}
