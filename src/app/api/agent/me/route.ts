import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { agentReason } from "@/lib/statusReason";

export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) {
    return NextResponse.json({ error: "Channel Partner profile not found" }, { status: 404 });
  }

  return NextResponse.json({ ...agent, statusReason: agentReason(agent) });
}
