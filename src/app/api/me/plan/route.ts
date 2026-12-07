import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { planCardsFor } from "@/lib/planSummary";

// "Do I have to pay?" for the signed-in buyer, owner or channel partner (app).
export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ cards: await planCardsFor({ id: session.user.id, role: session.user.role }) });
}
