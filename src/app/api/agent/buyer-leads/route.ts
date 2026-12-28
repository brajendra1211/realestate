import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { visibleInterestsForAgent, shopLink } from "@/lib/buyerInterest";
import { acceptedBuyersFor } from "@/lib/buyerLeads";

// Buyers who asked about a property: the ones waiting for a partner and the ones this partner already took.
export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const [waiting, accepted] = await Promise.all([visibleInterestsForAgent(g.agent.id), acceptedBuyersFor(g.agent.id)]);
  return NextResponse.json({ shopLink: g.agent.agentCode ? shopLink(g.agent.agentCode) : null, waiting, accepted });
}
