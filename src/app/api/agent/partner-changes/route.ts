import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { recentPartnerChanges } from "@/lib/partnerChange";

// Requests a customer took away from this partner (with the reason), last two weeks.
export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  return NextResponse.json({ changes: await recentPartnerChanges(g.agent.id) });
}
