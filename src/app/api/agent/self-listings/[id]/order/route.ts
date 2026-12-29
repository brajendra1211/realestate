import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { createSelfListingOrder, SelfListingError } from "@/lib/selfListing";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  const { id } = await params;
  try {
    const o = await createSelfListingOrder(r.agent.id, id);
    return NextResponse.json({ orderId: o.order.id, amountPaise: o.order.amount, keyId: o.keyId, amount: o.amount, plan: o.plan, title: o.title });
  } catch (e) {
    return fail(e instanceof SelfListingError ? e : null, "Could not start the payment.");
  }
}
