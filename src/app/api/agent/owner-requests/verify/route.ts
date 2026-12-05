import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { verifyAndPublish } from "@/lib/listingRequest";

// The owner reads out the OTP: the property is verified; the owner then pays to take it live.
export async function POST(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id, code } = (await request.json().catch(() => ({}))) as { id?: string; code?: string };
  if (!id || !code) return fail(null, "Missing id or code");
  try {
    const r = await verifyAndPublish(id, g.agent.id, code);
    return NextResponse.json({ ok: true, status: r.status });
  } catch (e) {
    return fail(e);
  }
}
