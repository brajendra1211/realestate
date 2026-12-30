import { NextResponse } from "next/server";
import { requirePaidAgentApi } from "@/lib/agentApi";
import { createBroadcast, getBroadcastsForAgent, broadcastErrorText, BroadcastServiceError } from "@/lib/broadcast";
import type { BroadcastTxnType } from "@/generated/prisma";

export async function GET() {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;
  return NextResponse.json(await getBroadcastsForAgent(g.agent.id));
}

export async function POST(request: Request) {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  try {
    const broadcast = await createBroadcast(g.agent.id, {
      radiusKm: Number(body.radiusKm),
      society: body.society ? String(body.society) : null,
      flatSize: String(body.flatSize ?? ""),
      txnType: String(body.txnType ?? "BUY") as BroadcastTxnType,
      budgetMin: Number(body.budgetMin ?? 0),
      budgetMax: Number(body.budgetMax ?? 0),
    });
    return NextResponse.json(broadcast, { status: 201 });
  } catch (error) {
    if (error instanceof BroadcastServiceError) return NextResponse.json({ error: broadcastErrorText(error.message) }, { status: 400 });
    console.error("Creating broadcast failed", error);
    return NextResponse.json({ error: "Failed to create broadcast" }, { status: 500 });
  }
}
