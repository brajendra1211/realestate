import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { markProspectJoined, ProspectError } from "@/lib/prospects";

/** "Mark joined" (installed apps call this address, so it keeps its old name). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  const { id } = await params;
  try {
    await markProspectJoined(r.agent.id, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e instanceof ProspectError ? e : null, "Could not update.");
  }
}
