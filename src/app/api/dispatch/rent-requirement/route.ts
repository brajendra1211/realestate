import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { DispatchServiceError } from "@/lib/dispatch";
import { confirmRentRequirement, createRentRequirementOrder, rentRequirementFee, RENT_TASK_ERROR_TEXT } from "@/lib/rentTask";

// The fee, so the form can show it before the customer is signed in.
export async function GET() {
  return NextResponse.json({ fee: await rentRequirementFee() });
}

// A paid Rent requirement. First call (no payment ids) checks the form and opens the Razorpay order;
// the second call, with the payment ids, saves it and alerts nearby partners (Daily Task, no buzzer).
export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") return NextResponse.json({ error: "Please verify your mobile number first." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const form = body as Record<string, unknown>;
  const { razorpayOrderId: orderId, razorpayPaymentId: paymentId, razorpaySignature: signature } = form;

  try {
    if (typeof orderId === "string" && typeof paymentId === "string" && typeof signature === "string") {
      const task = await confirmRentRequirement(session.user.id, form, { orderId, paymentId, signature });
      return NextResponse.json({ id: task.id }, { status: 201 });
    }
    return NextResponse.json(await createRentRequirementOrder(session.user.id, form));
  } catch (e) {
    if (e instanceof DispatchServiceError) return NextResponse.json({ error: RENT_TASK_ERROR_TEXT[e.message] ?? e.message }, { status: 400 });
    console.error("Rent requirement failed", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
