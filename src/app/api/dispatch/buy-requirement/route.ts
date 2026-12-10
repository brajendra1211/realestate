import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { createBuyRequirement, myRequirements, DispatchServiceError } from "@/lib/dispatch";

const TEXT: Record<string, string> = {
  cityRequired: "Please tell us the city you want to buy in.",
  nameRequired: "Please enter your name.",
  buyRequirementLimit: "You have already sent a few requirements today. Our team will call you soon.",
};

// A buyer's Buy requirement: no payment, goes straight to the company desk (admin Buy leads), never buzzes a partner.
export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Please sign in as a buyer." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    // source / phone are staff-only: a customer cannot send them.
    const { source: _s, phone: _p, buyerId: _b, ...safe } = body as Record<string, unknown>;
    void _s; void _p; void _b;
    const d = await createBuyRequirement({ ...safe, buyerId: session.user.id });
    return NextResponse.json({ id: d.id }, { status: 201 });
  } catch (e) {
    if (e instanceof DispatchServiceError) return NextResponse.json({ error: TEXT[e.message] ?? e.message }, { status: 400 });
    throw e;
  }
}

// The customer's own requirements and whether a partner has taken them up.
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Please sign in as a buyer." }, { status: 401 });
  return NextResponse.json({ items: await myRequirements(session.user.id) });
}
