import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { visibleInterestsForAgent, shopLink } from "@/lib/buyerInterest";
import { acceptedBuyersFor } from "@/lib/buyerLeads";
import { openedProperties, PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";

// Buyers who asked about a property: the ones waiting for a partner and the ones this partner already took. "opened" are
// other partners' properties this partner paid to open for a buyer.
export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const [waiting, accepted, opened] = await Promise.all([visibleInterestsForAgent(g.agent.id), acceptedBuyersFor(g.agent.id), openedProperties(g.agent.id)]);
  return NextResponse.json({ shopLink: g.agent.agentCode ? shopLink(g.agent.agentCode) : null, waiting, accepted, opened, openFee: PARTNER_UNLOCK_FEE });
}
