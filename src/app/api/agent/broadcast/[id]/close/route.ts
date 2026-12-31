import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { closeBroadcast, broadcastErrorText, BroadcastServiceError } from "@/lib/broadcast";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id } = await context.params;
  try {
    await closeBroadcast(id, g.agent.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BroadcastServiceError) return NextResponse.json({ error: broadcastErrorText(error.message) }, { status: 400 });
    throw error;
  }
}
