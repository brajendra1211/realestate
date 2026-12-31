import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getListingBySlug } from "@/lib/listing";
import { createUnlockOrder, verifyAndUnlockListing, UnlockServiceError } from "@/lib/unlock";
import { createPartnerUnlockOrder, openWithCredit, PartnerUnlockError, verifyPartnerUnlock } from "@/lib/partnerUnlock";
import { getRazorpayKeyId } from "@/lib/razorpay";

// Two steps, both behind a real Razorpay payment:
//   1. POST {}                         -> creates an order (returns order + keyId)
//   2. POST {razorpay_* fields}        -> verifies the payment, then unlocks
// There is no way to unlock without a verified payment.
// A buyer pays once for every listing. A partner opens this one property (another partner's) with POST { useCredit: true };
// older app versions still pay for it.
export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  if (!session || (session.user.role !== "BUYER" && session.user.role !== "AGENT")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const listing = await getListingBySlug(slug);
  if (!listing) {
    return NextResponse.json({ error: "notFound" }, { status: 404 });
  }

  const isPartner = session.user.role === "AGENT";
  const body = await request.json().catch(() => ({}));

  try {
    if (isPartner && body?.useCredit === true) {
      await openWithCredit(session.user.id, listing.id);
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    if (body?.razorpayOrderId && body?.razorpayPaymentId && body?.razorpaySignature) {
      if (isPartner) {
        await verifyPartnerUnlock(session.user.id, listing.id, {
          razorpayOrderId: String(body.razorpayOrderId),
          razorpayPaymentId: String(body.razorpayPaymentId),
          razorpaySignature: String(body.razorpaySignature),
        });
        return NextResponse.json({ ok: true }, { status: 201 });
      }
      const unlock = await verifyAndUnlockListing(
        session.user.id,
        listing.id,
        String(body.razorpayOrderId),
        String(body.razorpayPaymentId),
        String(body.razorpaySignature)
      );
      return NextResponse.json(unlock, { status: 201 });
    }

    const result = await (isPartner ? createPartnerUnlockOrder : createUnlockOrder)(session.user.id, listing.id);
    if (result.alreadyUnlocked) return NextResponse.json({ alreadyUnlocked: true });
    if (!result.order) return NextResponse.json({ error: "paymentUnavailable" }, { status: 503 });
    return NextResponse.json({ requiresPayment: true, order: result.order, keyId: getRazorpayKeyId() }, { status: 402 });
  } catch (error) {
    if (error instanceof UnlockServiceError || error instanceof PartnerUnlockError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
