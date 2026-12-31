import { NextResponse } from "next/server";
import { requirePaidAgentApi } from "@/lib/agentApi";
import { BROCHURE_PACK_CREDITS, BROCHURE_PACK_PRICE } from "@/lib/brochure";
import { searchPartnerProperties } from "@/lib/partnerUnlock";

// Other partners' properties: ?q=code, area, society or city &listingType=RENT|SALE. One is opened with
// POST /api/listings/{slug}/unlock { useCredit: true }; then its partner and address come here too.
export async function GET(request: Request) {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;
  const params = new URL(request.url).searchParams;
  const items = await searchPartnerProperties(g.agent.id, { q: params.get("q"), listingType: params.get("listingType") });
  return NextResponse.json({ credits: g.agent.brochureCredits, packPrice: BROCHURE_PACK_PRICE, packCredits: BROCHURE_PACK_CREDITS, items });
}
