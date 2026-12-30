import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { getOwnBroadcasts } from "@/lib/broadcast";

export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  return NextResponse.json(await getOwnBroadcasts(g.agent.id));
}
