"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { createUnlockOrder, verifyAndUnlockListing } from "@/lib/unlock";
import { openWithCredit, PartnerUnlockError } from "@/lib/partnerUnlock";
import { getRazorpayKeyId } from "@/lib/razorpay";

// Called from the client-side UnlockButton when Razorpay is configured —
// creates a real order for Checkout to open against. Returns null (rather
// than redirecting) so the client can decide what to do: open Checkout, or
// discover the listing is already unlocked and just refresh.
// A buyer pays once for every listing.
export async function createUnlockOrderAction(agentListingId: string, slug: string) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    redirect(`/buyer/login?next=${encodeURIComponent(`/listings/${slug}`)}`);
  }

  const result = await createUnlockOrder(session.user.id, agentListingId);
  if (result.alreadyUnlocked) return { alreadyUnlocked: true as const };
  if (!result.order) return { alreadyUnlocked: false as const, order: null, keyId: null };

  return { alreadyUnlocked: false as const, order: result.order, keyId: getRazorpayKeyId() };
}

// Called directly from the client (UnlockButton) after Razorpay Checkout
// reports success — verifies the signature server-side before crediting
// anything. Returns rather than calling redirect(): this is invoked as a
// plain async call inside the caller's own try/catch, and a thrown
// NEXT_REDIRECT would be swallowed by that catch as if it were a real
// failure — UnlockButton does the actual navigation itself via
// window.location.href once this resolves, same as its alreadyUnlocked path.
export async function verifyUnlockPaymentAction(input: {
  agentListingId: string;
  slug: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    redirect(`/buyer/login?next=${encodeURIComponent(`/listings/${input.slug}`)}`);
  }

  await verifyAndUnlockListing(
    session.user.id,
    input.agentListingId,
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature
  );
}

/** A partner opens another partner's property with one credit. The text of a refusal is returned: a thrown one never reaches the browser. */
export async function openWithCreditAction(agentListingId: string): Promise<{ error?: string }> {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  try {
    await openWithCredit(session.user.id, agentListingId);
    return {};
  } catch (e) {
    if (e instanceof PartnerUnlockError) return { error: e.message };
    throw e;
  }
}
