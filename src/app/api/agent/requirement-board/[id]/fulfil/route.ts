import { NextResponse } from "next/server";
import { requirePaidAgentApi } from "@/lib/agentApi";
import { fulfilRequirement, DispatchServiceError } from "@/lib/dispatch";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requirePaidAgentApi();
  if ("error" in g) return g.error;
  const { id } = await ctx.params;
  try {
    return NextResponse.json(await fulfilRequirement(id, g.agent.id));
  } catch (e) {
    if (e instanceof DispatchServiceError) {
      const msg = e.message === "alreadyTaken" ? "Another partner has just taken this requirement." : "Requirement not found.";
      return NextResponse.json({ error: msg }, { status: e.message === "alreadyTaken" ? 409 : 404 });
    }
    throw e;
  }
}
