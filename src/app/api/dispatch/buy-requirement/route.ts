import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createBuyRequirement, myRequirements, DispatchServiceError } from "@/lib/dispatch";
import { confirmBuyRequirement, createBuyRequirementOrder, RENT_TASK_ERROR_TEXT } from "@/lib/rentTask";

const TEXT: Record<string, string> = {
  cityRequired: "Please tell us the city you want to buy in.",
  nameRequired: "Please enter your name.",
  buyRequirementLimit: "You have already sent a few requirements today. Our team will call you soon.",
};

// A buyer's Buy requirement: goes straight to the company desk (admin Buy leads), never buzzes a partner.
// With `pay: true` it is paid: the first call opens the Razorpay order, the second (with the payment ids) saves it.
// App versions released before the fee send no `pay` and are still saved free.
export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Please sign in as a buyer." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    // source / phone are staff-only: a customer cannot send them.
    const { source: _s, buyerId: _b, pay, razorpayOrderId, razorpayPaymentId, razorpaySignature, ...safe } = body as Record<string, unknown>;
    void _s; void _b;
    // A number is taken from the form only when the account has none.
    const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { phone: true } });
    const input = { ...safe, phone: me?.phone ? "" : safe.phone, buyerId: session.user.id };
    if (pay === true) {
      if (typeof razorpayOrderId === "string" && typeof razorpayPaymentId === "string" && typeof razorpaySignature === "string") {
        const saved = await confirmBuyRequirement(input, { orderId: razorpayOrderId, paymentId: razorpayPaymentId, signature: razorpaySignature });
        return NextResponse.json({ id: saved.id }, { status: 201 });
      }
      return NextResponse.json(await createBuyRequirementOrder(input));
    }
    const d = await createBuyRequirement(input);
    return NextResponse.json({ id: d.id }, { status: 201 });
  } catch (e) {
    if (e instanceof DispatchServiceError) return NextResponse.json({ error: TEXT[e.message] ?? RENT_TASK_ERROR_TEXT[e.message] ?? e.message }, { status: 400 });
    throw e;
  }
}

// The customer's own requirements and whether a partner has taken them up.
export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Please sign in as a buyer." }, { status: 401 });
  return NextResponse.json({ items: await myRequirements(session.user.id) });
}
