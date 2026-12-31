import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { createAgentListing, type CreateAgentListingInput } from "@/lib/listing";
import { matchListingToWatches } from "@/lib/watchlist";
import { canAutoCredit } from "@/lib/commissionMode";
import { listingPlanDays, splitListingFee } from "@/lib/commission";
import { isTakenDown, listingStatus } from "@/lib/statusReason";
import { createRazorpayOrder, fetchRazorpayOrder, getRazorpayKeyId, isRazorpayConfigured, verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import type { AgentListing } from "@/generated/prisma";

// Every property a Channel Partner lists themselves, for Sell or Rent, with no owner and no OTP. It is saved hidden;
// paying the listing plan makes it live straight away. Renewing any of the partner's listings is paid here too.

const DAY_MS = 86_400_000;

export class SelfListingError extends Error {}

/** The one plan. A list, because the app reads a list of plans. */
export async function getSelfListingPlans() {
  const s = await getSiteSettings();
  return [{ id: "BASIC" as const, name: "Listing plan", price: s.basicListingFee, days: listingPlanDays("BASIC"), note: "Live for 30 days" }];
}

type PayState = Pick<AgentListing, "selfListed" | "approvalStatus" | "isDelisted" | "listingExpiresAt" | "statusNote">;

/** FIRST = a new listing waiting for its plan; RENEWAL = it has ended or ends within 7 days; null = nothing to pay now. */
export function listingPaymentDue(l: PayState): "FIRST" | "RENEWAL" | null {
  if (l.selfListed && l.approvalStatus === "PENDING") return "FIRST";
  if (isTakenDown(l)) return null;
  const ending = l.isDelisted || (!!l.listingExpiresAt && l.listingExpiresAt.getTime() <= Date.now() + 7 * DAY_MS);
  return ending && l.approvalStatus === "APPROVED" ? "RENEWAL" : null;
}

export async function createSelfListing(agentId: string, input: CreateAgentListingInput) {
  if (input.listingType !== "SALE" && input.listingType !== "RENT") throw new SelfListingError("Choose Sell or Rent Out.");
  return createAgentListing(agentId, { ...input, listingPlan: "BASIC" }, { selfListed: true });
}

async function ownListing(agentId: string, listingId: string) {
  const l = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!l || l.agentId !== agentId) throw new SelfListingError("Listing not found.");
  return l;
}

/** The Razorpay order for the listing's plan fee (first payment or renewal). */
export async function createSelfListingOrder(agentId: string, listingId: string) {
  const l = await ownListing(agentId, listingId);
  if (!listingPaymentDue(l)) {
    throw new SelfListingError(l.approvalStatus === "APPROVED" && !isTakenDown(l) ? "This listing is already paid and live." : "This listing is with our team, so it cannot be paid for now.");
  }
  if (!isRazorpayConfigured()) throw new SelfListingError("Online payment is not available right now.");
  const [p] = await getSelfListingPlans();
  // The order carries the plan and the time it was made: markListingPaid() reads both.
  const order = await createRazorpayOrder(p.price, `selflist_${l.id}_${p.id}_${Date.now()}`);
  if (!order) throw new SelfListingError("Could not start the payment. Please try again.");
  await prisma.agentListing.update({ where: { id: l.id }, data: { razorpayOrderId: order.id } });
  return { order, keyId: getRazorpayKeyId(), amount: p.price, plan: p.id, title: l.title };
}

export async function confirmSelfListingPayment(
  agentId: string,
  listingId: string,
  p: { razorpayOrderId?: string | null; razorpayPaymentId?: string | null; razorpaySignature?: string | null },
) {
  const l = await ownListing(agentId, listingId);
  const { razorpayOrderId: orderId, razorpayPaymentId: paymentId, razorpaySignature: signature } = p;
  // The order was made by us with the plan's price, so a genuine signature on an order for this listing is enough.
  const order = orderId && paymentId && signature && verifyRazorpayPaymentSignature(orderId, paymentId, signature) ? await fetchRazorpayOrder(orderId) : null;
  if (!order?.receipt?.startsWith(`selflist_${l.id}_`)) throw new SelfListingError("We could not verify this payment.");
  return markListingPaid(order.receipt, paymentId!, order.amount);
}

// selflist_<listing id>_<plan>_<time the order was made>; the oldest orders have no plan part, GOLD is the old 90-day plan.
const ORDER_REF = /^selflist_([^_]+)_(?:(BASIC|GOLD)_)?(\d+)$/;

/**
 * Paid: the listing goes live (or stays live) for the plan's days. Checkout and webhook both call this, and an old
 * payment can be sent again, so an order counts only if it was made after the last payment that was used.
 * shortcut: the listing keeps only its latest payment, add a payments table when older ones must show in the admin panel.
 */
async function markListingPaid(ref: string, paymentId: string, amountPaise: number) {
  const m = ORDER_REF.exec(ref);
  const l = m && (await prisma.agentListing.findUnique({ where: { id: m[1] }, include: { listingRequest: { select: { id: true } } } }));
  if (!m || !l) return null;
  const plan = (m[2] as "BASIC" | "GOLD" | undefined) ?? l.listingPlan;
  const now = new Date();
  const first = l.selfListed && l.paymentStatus !== "PAID";
  const fee = Math.round(amountPaise / 100);
  // Renewing early keeps the days that are left.
  const from = !first && !l.isDelisted && l.listingExpiresAt && l.listingExpiresAt > now ? l.listingExpiresAt : now;
  // The partner's royalty is for a customer's listing; on their own listing they simply pay the fee.
  const forCustomer = !l.selfListed && (!!l.listingRequest || l.source === "CUSTOMER_GOLD");
  const creditTo = forCustomer && l.agentId && (await canAutoCredit("REFERRAL_CUSTOMER_RENEWAL", l.agentId)) ? l.agentId : null;
  const { agent: agentSplit, company } = splitListingFee(fee, await getSiteSettings());

  const used = await prisma.$transaction(async (tx) => {
    const claim = await tx.agentListing.updateMany({
      where: { id: l.id, OR: [{ paidAt: null }, { paidAt: { lt: new Date(Number(m[3])) } }] },
      data: {
        paidAt: now,
        razorpayPaymentId: paymentId,
        listingPlan: plan,
        listingFee: fee,
        listingAgentSplit: forCustomer ? agentSplit : 0,
        listingCompanySplit: forCustomer ? company : fee,
        listingExpiresAt: new Date(from.getTime() + listingPlanDays(plan) * DAY_MS),
        isDelisted: false,
        delistedAt: null,
        ...(l.approvalStatus === "REJECTED" ? {} : { statusNote: null }),
        expiryWarning7dSentAt: null,
        expiryWarning2dSentAt: null,
        ...(l.selfListed ? { paymentStatus: "PAID" } : {}),
        ...(first ? { agreementStartDate: now, agreementExpiryDate: new Date(now.getTime() + 180 * DAY_MS) } : {}),
        ...(first && l.approvalStatus === "PENDING" ? { approvalStatus: "APPROVED" as const } : {}),
      },
    });
    if (claim.count === 0) return false;
    if (creditTo) {
      await tx.agentProfile.update({ where: { id: creditTo }, data: { walletBalance: { increment: agentSplit } } });
      await tx.commissionLedgerEntry.create({
        data: { agentId: creditTo, type: "REFERRAL_CUSTOMER_RENEWAL", amount: agentSplit, refId: l.id, note: `Partner share of the ₹${fee} renewal fee for "${l.title}"` },
      });
    }
    return true;
  });
  if (used && first) void matchListingToWatches(l.id).catch(() => {});
  const updated = await prisma.agentListing.findUniqueOrThrow({ where: { id: l.id } });
  if (!used && updated.razorpayPaymentId !== paymentId) console.error(`Listing ${l.id}: payment ${paymentId} was not used, the listing was already paid. Refund it if it is new.`);
  return updated;
}

/** Razorpay webhook: an order whose reference is a listing was paid. */
export async function handleSelfListingWebhook(ref: string, paymentId: string, amountPaise: number) {
  return !!(await markListingPaid(ref, paymentId, amountPaise));
}

export async function listSelfListings(agentId: string) {
  const now = Date.now();
  const [plan] = await getSelfListingPlans();
  const rows = await prisma.agentListing.findMany({
    where: { agentId, selfListed: true },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, slug: true, title: true, listingType: true, propertyType: true, price: true, listingPlan: true, listingFee: true,
      paymentStatus: true, approvalStatus: true, paidAt: true, listingExpiresAt: true, isDelisted: true, statusNote: true, isBooked: true, createdAt: true,
      images: { select: { url: true }, orderBy: { order: "asc" }, take: 1 },
      masterProperty: { select: { masterId: true, city: true, locality: true } },
    },
  });
  return rows.map((l) => ({
    ...l,
    due: listingPaymentDue({ ...l, selfListed: true }),
    // An unpaid listing is charged today's fee, not the one from the day it was saved.
    listingFee: listingPaymentDue({ ...l, selfListed: true }) ? plan.price : l.listingFee,
    statusInfo: listingStatus({ ...l, selfListed: true }),
    expired: l.paymentStatus === "PAID" && (l.isDelisted || (!!l.listingExpiresAt && l.listingExpiresAt.getTime() < now)),
  }));
}
