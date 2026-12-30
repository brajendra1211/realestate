import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { changePropertyPartner, PartnerChangeError } from "@/lib/partnerChange";

// "Change channel partner" under a property: a reason is required, the partner is told, and the buyer can ring the buzzer again.
export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    await changePropertyPartner(session.user.id, body?.reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof PartnerChangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Buyer partner change failed", error);
    return NextResponse.json({ error: "Could not change the partner right now." }, { status: 500 });
  }
}
