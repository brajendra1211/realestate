import { NextResponse } from "next/server";
import { payVerifiedRequestAction } from "@/app/list-property/request/actions";

// Mobile app: the owner picks a plan and pays after the partner verified the property.
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { requestId?: string; statusToken?: string; plan?: string };
  try {
    const r = await payVerifiedRequestAction(String(b.requestId ?? ""), String(b.statusToken ?? ""), b.plan === "GOLD" ? "GOLD" : "BASIC");
    return NextResponse.json(r);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not start the payment." }, { status: 400 });
  }
}
