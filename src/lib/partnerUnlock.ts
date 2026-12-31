import { prisma } from "@/lib/prisma";
import { canSeeFullListing } from "@/lib/access";
import { partnerForListing } from "@/lib/booking";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { BROCHURE_PACK_CREDITS, BROCHURE_PACK_PRICE } from "@/lib/brochure";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";

/**
 * A partner's buyer liked a property of another partner: the partner opens it with one credit (the same credits as the
 * brochure maker) and gets its full address and the other partner's name, code and number. Once per property.
 *
 * shortcut: this rupee price is only for app versions that cannot send a credit yet; delete it, with the Razorpay steps
 * below, once the iPhone app is updated too.
 */
export const PARTNER_UNLOCK_FEE = 1;

export class PartnerUnlockError extends Error {}

const receiptFor = (agentId: string, agentListingId: string) => `partner_${agentListingId}_${agentId}`;

/** Null when this partner already sees the property in full; throws when it cannot be opened. */
async function partnerWhoMayOpen(userId: string, agentListingId: string) {
  if (await canSeeFullListing({ id: userId, role: "AGENT" }, agentListingId)) return null;
  const [agent, listing] = await Promise.all([
    prisma.agentProfile.findUnique({ where: { userId }, select: { id: true, status: true, primeStatus: true } }),
    prisma.agentListing.findUnique({ where: { id: agentListingId }, select: { approvalStatus: true, isDelisted: true, isBooked: true } }),
  ]);
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) {
    throw new PartnerUnlockError("Only active channel partners can open another partner's property.");
  }
  if (!listing || listing.approvalStatus !== "APPROVED" || listing.isDelisted) throw new PartnerUnlockError("This listing is not live.");
  if (listing.isBooked) throw new PartnerUnlockError("This property is already booked.");
  return agent;
}

/** Spends one credit and opens the property. No credit is taken for a property that is already open or not available. */
export async function openWithCredit(userId: string, agentListingId: string) {
  const agent = await partnerWhoMayOpen(userId, agentListingId);
  if (!agent) return;
  const opened = await prisma.$transaction(async (tx) => {
    // Two taps at once wait here for each other, so the second one finds the property open.
    await tx.$queryRaw`SELECT id FROM AgentProfile WHERE id = ${agent.id} FOR UPDATE`;
    const key = { agentId: agent.id, agentListingId };
    if (await tx.partnerListingUnlock.findUnique({ where: { agentId_agentListingId: key }, select: { id: true } })) return false;
    const spent = await tx.agentProfile.updateMany({ where: { id: agent.id, brochureCredits: { gte: 1 } }, data: { brochureCredits: { decrement: 1 } } });
    if (spent.count !== 1) throw new PartnerUnlockError(`You have no credits left. Recharge ₹${BROCHURE_PACK_PRICE} for ${BROCHURE_PACK_CREDITS} credits.`);
    // Amount 0: the money came in with the recharge.
    await tx.partnerListingUnlock.create({ data: { ...key, amount: 0, razorpayOrderId: "CREDIT", razorpayPaymentId: "CREDIT" } });
    return true;
  });
  if (opened) await tellListingPartner(agent.id, agentListingId).catch((e) => console.error("partner unlock message failed", e));
}

const PARTNER = { select: { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } } as const;

/**
 * Other partners' properties for the partner's own search: every word must be in the property code, title, society, area
 * or city. The address and the partner's name, code and number come only with a property this partner has opened.
 * Booked ones are listed too, after the free ones, but cannot be opened any more.
 */
export async function searchPartnerProperties(agentId: string, filters: { q?: string | null; listingType?: string | null }) {
  const words = (filters.q ?? "").trim().slice(0, 100).split(/[\s,]+/).filter(Boolean);
  const rows = await prisma.agentListing.findMany({
    where: {
      approvalStatus: "APPROVED",
      isDelisted: false,
      ...(filters.listingType === "RENT" || filters.listingType === "SALE" ? { listingType: filters.listingType } : {}),
      attachedAgents: { none: { agentId } },
      AND: [
        { OR: [{ listingExpiresAt: null }, { listingExpiresAt: { gt: new Date() } }] },
        { OR: [{ agentId: { not: agentId } }, { agentId: null, attachedAgents: { some: {} } }] },
        ...words.map((w) => ({
          OR: [
            { title: { contains: w } },
            { societyName: { contains: w } },
            { masterProperty: { OR: [{ masterId: { contains: w } }, { city: { contains: w } }, { locality: { contains: w } }] } },
          ],
        })),
      ],
    },
    orderBy: [{ isBooked: "asc" }, { createdAt: "desc" }],
    take: 60,
    select: {
      id: true, isBooked: true, slug: true, title: true, price: true, listingType: true, propertyType: true, bedrooms: true, exactAddress: true,
      images: { orderBy: { order: "asc" }, take: 1, select: { url: true } },
      masterProperty: { select: { masterId: true, city: true, locality: true } },
      agent: PARTNER,
      attachedAgents: { orderBy: { createdAt: "asc" }, take: 1, select: { agent: PARTNER } },
      partnerUnlocks: { where: { agentId }, select: { id: true } },
    },
  });
  return rows.map((l) => {
    const partner = l.partnerUnlocks.length > 0 ? (l.agent ?? l.attachedAgents[0]?.agent) : null;
    return {
      id: l.id,
      slug: l.slug,
      title: l.title,
      price: l.price,
      rent: l.listingType === "RENT",
      booked: l.isBooked,
      kind: [l.bedrooms && `${l.bedrooms} BHK`, PROPERTY_TYPE_LABELS[l.propertyType] ?? l.propertyType].filter(Boolean).join(" "),
      where: [l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", "),
      propertyCode: l.masterProperty.masterId,
      photo: l.images[0]?.url ?? null,
      address: partner ? l.exactAddress : null,
      partner: partner ? { name: partner.user.name, code: partner.agentCode, phone: partner.user.phone, shop: partner.shopName } : null,
    };
  });
}

export type PartnerProperty = Awaited<ReturnType<typeof searchPartnerProperties>>[number];

export async function createPartnerUnlockOrder(userId: string, agentListingId: string) {
  const agent = await partnerWhoMayOpen(userId, agentListingId);
  if (!agent) return { alreadyUnlocked: true as const };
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
