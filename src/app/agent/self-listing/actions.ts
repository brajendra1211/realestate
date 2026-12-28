"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { confirmSelfListingPayment, createSelfListingOrder, SelfListingError } from "@/lib/selfListing";

async function agentId() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") throw new SelfListingError("Please log in again.");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) throw new SelfListingError("Partner profile not found.");
  return agent.id;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function createSelfListingOrderAction(listingId: string): Promise<Result<Awaited<ReturnType<typeof createSelfListingOrder>>>> {
  try {
    return { ok: true, data: await createSelfListingOrder(await agentId(), listingId) };
  } catch (e) {
    return { ok: false, error: e instanceof SelfListingError ? e.message : "Could not start the payment." };
  }
}

export async function confirmSelfListingPaymentAction(
  listingId: string,
  p: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
): Promise<Result<{ slug: string }>> {
  try {
    const l = await confirmSelfListingPayment(await agentId(), listingId, p);
    revalidatePath("/agent/self-listing");
    revalidatePath("/agent/listings");
    return { ok: true, data: { slug: l!.slug } };
  } catch (e) {
    return { ok: false, error: e instanceof SelfListingError ? e.message : "Payment could not be confirmed." };
  }
}
