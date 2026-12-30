import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { getChatThread, sendAgentChatMessage, broadcastErrorText, BroadcastServiceError } from "@/lib/broadcast";

type Context = { params: Promise<{ id: string; agentId: string }> };

function refused(error: unknown) {
  if (error instanceof BroadcastServiceError) return NextResponse.json({ error: broadcastErrorText(error.message) }, { status: 400 });
  throw error;
}

export async function GET(_request: Request, context: Context) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id, agentId } = await context.params;
  return getChatThread(id, g.agent.id, agentId).then((messages) => NextResponse.json(messages), refused);
}

export async function POST(request: Request, context: Context) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id, agentId } = await context.params;
  const body = await request.json().catch(() => ({}));
  return sendAgentChatMessage(id, g.agent.id, agentId, String(body?.message ?? "")).then((message) => NextResponse.json(message, { status: 201 }), refused);
}
