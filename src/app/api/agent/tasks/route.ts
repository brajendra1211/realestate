import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { DispatchServiceError } from "@/lib/dispatch";
import { acceptRentTask, rentTasksFor, RENT_TASK_ERROR_TEXT } from "@/lib/rentTask";

async function partnerId() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") return null;
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
  return agent?.id ?? null;
}

// The partner's Daily Task list.
export async function GET() {
  const id = await partnerId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ items: await rentTasksFor(id) });
}

// Accept one task: the customer's name and number open only to this partner.
export async function POST(request: Request) {
  const id = await partnerId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    return NextResponse.json(await acceptRentTask(String(body?.id ?? ""), id));
  } catch (e) {
    if (e instanceof DispatchServiceError) return NextResponse.json({ error: RENT_TASK_ERROR_TEXT[e.message] ?? e.message }, { status: 400 });
    throw e;
  }
}
