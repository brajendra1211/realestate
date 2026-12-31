import { NextResponse } from "next/server";
import { requirePaidAgentApi } from "@/lib/agentApi";
import { respondToBroadcast, broadcastErrorText, BroadcastServiceError } from "@/lib/broadcast";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;
  const { id } = await context.params;
  try {
    return NextResponse.json(await respondToBroadcast(id, g.agent.id), { status: 201 });
  } catch (error) {
    if (error instanceof BroadcastServiceError) return NextResponse.json({ error: broadcastErrorText(error.message) }, { status: 400 });
    throw error;
  }
}
