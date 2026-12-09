import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { changeOwnerPartner, PartnerChangeError } from "@/lib/partnerChange";

// The owner asks for another partner after one accepted: a reason is required and the partner is told.
export async function POST(request: Request) {
  const session = await auth();
  if (!session || (session.user.role !== "OWNER" && session.user.role !== "BUYER")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    await changeOwnerPartner(String(body?.requestId ?? ""), session.user.id, body?.reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof PartnerChangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Owner partner change failed", error);
    return NextResponse.json({ error: "Could not change the partner right now." }, { status: 500 });
  }
}
