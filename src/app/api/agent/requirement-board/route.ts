import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirementBoardFor } from "@/lib/dispatch";

// Every open Buy requirement in the partner's area. No client contact here: that opens on "I can fulfil this".
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true, status: true, primeStatus: true } });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ items: await requirementBoardFor(agent.id) });
}
