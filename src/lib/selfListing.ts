import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { createAgentListing, type CreateAgentListingInput } from "@/lib/listing";
import { matchListingToWatches } from "@/lib/watchlist";
import { createRazorpayOrder, getRazorpayKeyId, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";

// "Self Property Sell & Rent Out": a Channel Partner lists any property themselves, for Sell or Rent, with no owner
// and no OTP. It is saved hidden; paying the chosen listing plan makes it live straight away.

export class SelfListingError extends Error {}

export async function getSelfListingPlans() {
  const s = await getSiteSettings();
  return [
    { id: "BASIC" as const, name: "Basic", price: s.basicListingFee, days: 30, note: "Live for 1 month" },
    { id: "GOLD" as const, name: "Gold", price: s.goldListingFee, days: 90, note: "Live for 3 months" },
  ];
}

const receiptPrefix = (listingId: string) => `selflist_${listingId}_`;

export async function createSelfListing(agentId: string, input: CreateAgentListingInput) {
  if (input.listingType !== "SALE" && input.listingType !== "RENT") throw new SelfListingError("Choose Sell or Rent Out.");
  const listingPlan = input.listingPlan === "GOLD" ? "GOLD" : "BASIC";
  return createAgentListing(agentId, { ...input, listingPlan }, { selfListed: true });
}

async function ownUnpaid(agentId: string, listingId: string) {
  const l = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!l || l.agentId !== agentId || !l.selfListed) throw new SelfListingError("Listing not found.");
  return l;
}

/** The Razorpay order for the listing's plan fee. The plan can still be switched here, before paying. */
export async function createSelfListingOrder(agentId: string, listingId: string, plan?: "BASIC" | "GOLD") {
  let l = await ownUnpaid(agentId, listingId);
  if (l.paymentStatus === "PAID") throw new SelfListingError("This listing is already paid and live.");
  if (plan && plan !== l.listingPlan) {
    const p = (await getSelfListingPlans()).find((x) => x.id === plan)!;
    l = await prisma.agentListing.update({ where: { id: l.id }, data: { listingPlan: plan, listingFee: p.price } });
  }
  if (!isRazorpayConfigured()) throw new SelfListingError("Online payment is not available right now.");
  const order = await createRazorpayOrder(l.listingFee, `${receiptPrefix(l.id)}${Date.now()}`);
  if (!order) throw new SelfListingError("Could not start the payment. Please try again.");
  await prisma.agentListing.update({ where: { id: l.id }, data: { razorpayOrderId: order.id } });
  return { order, keyId: getRazorpayKeyId(), amount: l.listingFee, plan: l.listingPlan, title: l.title };
}

export async function confirmSelfListingPayment(
  agentId: string,
  listingId: string,
  p: { razorpayOrderId?: string | null; razorpayPaymentId?: string | null; razorpaySignature?: string | null },
) {
  const l = await ownUnpaid(agentId, listingId);
  if (l.paymentStatus === "PAID") return l;
  const ok = await verifyPaidOrder({
    orderId: p.razorpayOrderId,
    paymentId: p.razorpayPaymentId,
    signature: p.razorpaySignature,
    amountRupees: l.listingFee,
    receiptPrefix: receiptPrefix(l.id),
  });
  if (!ok) throw new SelfListingError("We could not verify this payment.");
  return markSelfListingPaid(l.id, p.razorpayPaymentId!);
}

/** Paid: the listing goes live now, for the plan's days. Safe to call twice (checkout + webhook). */
export async function markSelfListingPaid(listingId: string, paymentId: string) {
  const l = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!l || !l.selfListed) return null;
  if (l.paymentStatus === "PAID") return l;
  const days = l.listingPlan === "GOLD" ? 90 : 30;
  const now = new Date();
  const updated = await prisma.agentListing.update({
    where: { id: l.id },
    data: {
      paymentStatus: "PAID",
      paidAt: now,
      razorpayPaymentId: paymentId,
      approvalStatus: "APPROVED",
      isDelisted: false,
      listingExpiresAt: new Date(now.getTime() + days * 86_400_000),
      agreementStartDate: now,
      agreementExpiryDate: new Date(now.getTime() + 180 * 86_400_000),
    },
  });
  void matchListingToWatches(updated.id).catch(() => {});
  return updated;
}

/** Razorpay webhook: an order whose reference is a self listing was paid. */
export async function handleSelfListingWebhook(ref: string, paymentId: string, amountPaise: number) {
  const m = /^selflist_([^_]+)_/.exec(ref);
  if (!m) return false;
  const l = await prisma.agentListing.findUnique({ where: { id: m[1] } });
  if (!l || amountPaise !== l.listingFee * 100) return false;
  await markSelfListingPaid(l.id, paymentId);
  return true;
}

export async function listSelfListings(agentId: string) {
  const now = Date.now();
  const rows = await prisma.agentListing.findMany({
    where: { agentId, selfListed: true },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, slug: true, title: true, listingType: true, propertyType: true, price: true, listingPlan: true, listingFee: true,
      paymentStatus: true, paidAt: true, listingExpiresAt: true, isDelisted: true, createdAt: true,
      images: { select: { url: true }, orderBy: { order: "asc" }, take: 1 },
      masterProperty: { select: { city: true, locality: true } },
    },
  });
  return rows.map((l) => ({
    ...l,
    expired: l.paymentStatus === "PAID" && (l.isDelisted || (!!l.listingExpiresAt && l.listingExpiresAt.getTime() < now)),
  }));
}
