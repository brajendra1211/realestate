import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { createB2BDeal, getDealsForAgent, dealErrorText, DealServiceError } from "@/lib/deal";

export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  return NextResponse.json(await getDealsForAgent(g.agent.id));
}

export async function POST(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;

  const body = (await request.json().catch(() => null)) ?? {};
  // App versions from before name the other partner as the seller (or buyer) side.
  const other = [body.otherAgentId, body.sellerAgentId, body.buyerAgentId].find((id) => id && id !== g.agent.id);

  try {
    const deal = await createB2BDeal({
      broadcastId: String(body.broadcastId ?? ""),
      agentId: g.agent.id,
      otherAgentId: String(other ?? ""),
      dealValue: Number(body.dealValue),
      propertyTitle: body.propertyTitle ? String(body.propertyTitle) : null,
      note: body.note ? String(body.note) : null,
    });
    return NextResponse.json(deal, { status: 201 });
  } catch (error) {
    if (error instanceof DealServiceError) return NextResponse.json({ error: dealErrorText(error.message) }, { status: 400 });
    console.error("Failed to create deal", error);
    return NextResponse.json({ error: "Failed to create deal" }, { status: 500 });
  }
}
