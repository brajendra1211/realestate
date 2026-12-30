import { prisma } from "@/lib/prisma";
import { canSeeFullListing } from "@/lib/access";
import { partnerForListing } from "@/lib/booking";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";

/**
 * A partner's buyer liked a property of another partner: for this amount (rupees) the partner opens that property, with
 * its full address and the other partner's number. Paid once per property; the whole amount is the company's.
 */
export const PARTNER_UNLOCK_FEE = 1;

export class PartnerUnlockError extends Error {}

const receiptFor = (agentId: string, agentListingId: string) => `partner_${agentListingId}_${agentId}`;

export async function createPartnerUnlockOrder(userId: string, agentListingId: string) {
  if (await canSeeFullListing({ id: userId, role: "AGENT" }, agentListingId)) return { alreadyUnlocked: true as const };
  const [agent, listing] = await Promise.all([
    prisma.agentProfile.findUnique({ where: { userId }, select: { id: true, status: true, primeStatus: true } }),
    prisma.agentListing.findUnique({ where: { id: agentListingId }, select: { approvalStatus: true, isDelisted: true, isBooked: true } }),
  ]);
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) {
    throw new PartnerUnlockError("Only active channel partners can open another partner's property.");
  }
  if (!listing || listing.approvalStatus !== "APPROVED" || listing.isDelisted) throw new PartnerUnlockError("This listing is not live.");
  if (listing.isBooked) throw new PartnerUnlockError("This property is already booked.");
  if (!isRazorpayConfigured()) return { alreadyUnlocked: false as const, order: null };
  return { alreadyUnlocked: false as const, order: await createRazorpayOrder(PARTNER_UNLOCK_FEE, receiptFor(agent.id, agentListingId)) };
}

export type PaidOrder = { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string };

export async function verifyPartnerUnlock(userId: string, agentListingId: string, paid: PaidOrder) {
  const agent = await prisma.agentProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!agent) throw new PartnerUnlockError("No partner profile.");
  const valid = await verifyPaidOrder({
    orderId: paid.razorpayOrderId,
    paymentId: paid.razorpayPaymentId,
    signature: paid.razorpaySignature,
    amountRupees: PARTNER_UNLOCK_FEE,
    receiptPrefix: receiptFor(agent.id, agentListingId),
  });
  if (!valid) throw new PartnerUnlockError("Payment could not be confirmed.");
  await savePartnerUnlock(agent.id, agentListingId, paid);
}

/** Opens the property for this partner and tells the partner who has it. Only called once a real payment checks out. */
export async function savePartnerUnlock(agentId: string, agentListingId: string, paid: Pick<PaidOrder, "razorpayOrderId" | "razorpayPaymentId">) {
  const { count } = await prisma.partnerListingUnlock.createMany({
    data: [{ agentId, agentListingId, amount: PARTNER_UNLOCK_FEE, razorpayOrderId: paid.razorpayOrderId, razorpayPaymentId: paid.razorpayPaymentId }],
    skipDuplicates: true,
  });
  // The same payment confirmed twice opens and tells once.
  if (count > 0) await tellListingPartner(agentId, agentListingId).catch((e) => console.error("partner unlock message failed", e));
}

/** The buyer's name and number stay with the partner who opened the property. */
async function tellListingPartner(agentId: string, agentListingId: string) {
  const [from, listing] = await Promise.all([
    prisma.agentProfile.findUniqueOrThrow({ where: { id: agentId }, select: { agentCode: true, user: { select: { name: true, phone: true } } } }),
    prisma.agentListing.findUniqueOrThrow({ where: { id: agentListingId }, select: { id: true, agentId: true, title: true } }),
  ]);
  const partnerId = await partnerForListing(listing);
  if (!partnerId) return;
  const to = await prisma.agentProfile.findUniqueOrThrow({ where: { id: partnerId }, select: { user: { select: { id: true, phone: true, email: true } } } });
  const title = "A partner has a buyer for your property";
  const text = `Partner ${from.user.name} (${from.agentCode}) has a buyer for your property "${listing.title}". Call them on ${from.user.phone ?? "the number in their shop"}.`;
  await sendPushToUser(to.user.id, { title, body: text }, { type: "partner-unlock" }).catch(() => {});
  await notifyUser(to.user, text, title);
}

/** The properties this partner has opened, newest first. */
export async function openedProperties(agentId: string) {
  const rows = await prisma.partnerListingUnlock.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { agentListing: { select: { slug: true, title: true, price: true, listingType: true, masterProperty: { select: { masterId: true, city: true, locality: true } } } } },
  });
  return rows.map(({ agentListing: l }) => ({
    slug: l.slug,
    title: l.title,
    price: l.price,
    rent: l.listingType === "RENT",
    where: [l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", "),
    propertyCode: l.masterProperty.masterId,
  }));
}
