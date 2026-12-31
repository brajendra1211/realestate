import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { brochurePath, createBrochure, BROCHURE_PACK_CREDITS, BROCHURE_PACK_PRICE, type BrochureData } from "@/lib/brochure";
import { posterOf } from "@/components/agent/BrochureView";
import { absoluteUrl } from "@/lib/seo";

const forApp = (b: { id: string; title: string; data: string; createdAt: Date }) => ({
  id: b.id,
  title: b.title,
  createdAt: b.createdAt.toISOString(),
  url: absoluteUrl(brochurePath(b.id)),
  poster: posterOf(JSON.parse(b.data) as BrochureData),
});

export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const brochures = await prisma.brochure.findMany({
    where: { agentId: g.agent.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({
    credits: g.agent.brochureCredits,
    packPrice: BROCHURE_PACK_PRICE,
    packCredits: BROCHURE_PACK_CREDITS,
    brochures: brochures.map(forApp),
  });
}

// Body: { property: "<listing link, slug or code>" }. Uses one credit, unless the partner already has this same brochure.
export async function POST(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { property } = (await request.json().catch(() => ({}))) as { property?: string };
  try {
    const { brochure, reused } = await createBrochure(g.agent.id, String(property ?? ""));
    return NextResponse.json({ ...forApp(brochure), reused }, { status: 201 });
  } catch (e) {
    return fail(e, "Could not create the brochure.");
  }
}
