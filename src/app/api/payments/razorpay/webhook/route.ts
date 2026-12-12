import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { fetchRazorpayOrder } from "@/lib/razorpay";
import { linkProspectReferrer, markPartnerJoinedByPayment } from "@/lib/prospects";
import { handleSelfListingWebhook } from "@/lib/selfListing";

// Razorpay webhook (Dashboard > Settings > Webhooks): URL https://<site>/api/payments/razorpay/webhook, events
// payment.captured and order.paid, secret = RAZORPAY_WEBHOOK_SECRET in .env.
//
// The app and website already confirm each payment when checkout closes; this is the server-to-server backup:
//  - Channel Partner joining fee (agentreg_*): the new partner's mobile is matched to the prospect boards, and every
//    matching entry turns Joined with its reminders auto-stopped.
//  - Self Property listing (selflist_*): the listing goes live even if the partner closed the app mid-payment.
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });

  const raw = await request.text();
  const given = request.headers.get("x-razorpay-signature") ?? "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(given, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } };
      order?: { entity?: { id?: string; amount_paid?: number; notes?: { ref?: string } } };
    };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad body" }, { status: 400 });
  }
  if (event.event !== "payment.captured" && event.event !== "order.paid") return NextResponse.json({ ok: true, ignored: true });

  const payment = event.payload?.payment?.entity;
  const orderId = payment?.order_id ?? event.payload?.order?.entity?.id;
  if (!payment?.id || !orderId) return NextResponse.json({ ok: true, ignored: true });

  // The order's own reference says what was paid for (payment.captured does not carry the order notes).
  const ref = event.payload?.order?.entity?.notes?.ref ?? (await fetchRazorpayOrder(orderId))?.receipt ?? "";
  const amount = payment.amount ?? event.payload?.order?.entity?.amount_paid ?? 0;

  if (ref.startsWith("agentreg_")) {
    const agentId = ref.split("_")[1];
    const agent = agentId ? await prisma.agentProfile.findUnique({ where: { id: agentId }, select: { id: true } }) : null;
    if (agent) await linkProspectReferrer(agent.id).catch(() => null); // only while the plan is not active yet
    const matched = agent ? await markPartnerJoinedByPayment(agent.id) : 0;
    return NextResponse.json({ ok: true, matched });
  }
  if (ref.startsWith("selflist_")) {
    const live = await handleSelfListingWebhook(ref, payment.id, amount);
    return NextResponse.json({ ok: true, live });
  }
  return NextResponse.json({ ok: true, ignored: true });
}
