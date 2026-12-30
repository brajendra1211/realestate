import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { advanceDealStage, dealErrorText, DealServiceError } from "@/lib/deal";
import type { DealStatus } from "@/generated/prisma";

// A partner moves their own deal. Our team does it on /admin/deals.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) ?? {};

  try {
    return NextResponse.json(await advanceDealStage(id, String(body.status ?? "") as DealStatus, g.agent.id, Number(body.tokenAmount)));
  } catch (error) {
    if (error instanceof DealServiceError) return NextResponse.json({ error: dealErrorText(error.message) }, { status: 400 });
    console.error("Failed to advance deal stage", error);
    return NextResponse.json({ error: "Failed to advance deal stage" }, { status: 500 });
  }
}
