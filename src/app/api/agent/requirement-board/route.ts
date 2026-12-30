import { NextResponse } from "next/server";
import { requirePaidAgentApi } from "@/lib/agentApi";
import { requirementBoardFor, takenRequirements } from "@/lib/dispatch";

// Every open Buy requirement in the partner's area, without the client's contact: that opens on "I can fulfil this".
// `taken` are the clients this partner already took, with their number.
export async function GET() {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;
  const [items, taken] = await Promise.all([requirementBoardFor(g.agent.id), takenRequirements(g.agent.id)]);
  return NextResponse.json({ items, taken });
}
