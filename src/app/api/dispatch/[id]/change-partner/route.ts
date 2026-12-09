import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { changeBuyerPartner, PartnerChangeError } from "@/lib/partnerChange";

// The buyer asks for another partner after one accepted: a reason is required and the partner is told.
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  try {
    await changeBuyerPartner(id, session.user.id, body?.reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof PartnerChangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Buyer partner change failed", error);
    return NextResponse.json({ error: "Could not change the partner right now." }, { status: 500 });
  }
}
