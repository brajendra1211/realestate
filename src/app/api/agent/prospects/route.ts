import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { addProspect, ProspectError } from "@/lib/prospects";
import { prospectRowsFor } from "@/lib/prospectRows";

/** Leads & Invites board: Channel Partner Joining / Property Rent Out / Property Sale. */
export async function GET() {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  return NextResponse.json({ prospects: await prospectRowsFor(r.agent.id) });
}

export async function POST(request: Request) {
  const r = await requireAgentApi();
  if ("error" in r) return r.error;
  const body = await request.json().catch(() => ({}));
  try {
    const p = await addProspect(r.agent.id, { kind: body?.kind, name: body?.name, phone: body?.phone });
    return NextResponse.json({ id: p.id }, { status: 201 });
  } catch (e) {
    return fail(e instanceof ProspectError ? e : null, "Could not save. Please try again.");
  }
}
