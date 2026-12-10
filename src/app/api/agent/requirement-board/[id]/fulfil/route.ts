import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { fulfilRequirement, DispatchServiceError } from "@/lib/dispatch";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, primeStatus: true } });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    return NextResponse.json(await fulfilRequirement(id, agent.id));
  } catch (e) {
    if (e instanceof DispatchServiceError) {
      const msg = e.message === "alreadyTaken" ? "Another partner has just taken this requirement." : "Requirement not found.";
      return NextResponse.json({ error: msg }, { status: e.message === "alreadyTaken" ? 409 : 404 });
    }
    throw e;
  }
}
