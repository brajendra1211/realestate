import { prisma } from "@/lib/prisma";
import { canAutoCredit } from "@/lib/commissionMode";
import { computeSplit } from "@/lib/commission";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { partnerOfBuyer } from "@/lib/buyerInterest";
import { buyerPaidOnQr } from "@/lib/partnerChange";
import { buyerHasPaidAccess } from "@/lib/access";
import type { getAgentByCode } from "@/lib/agent";
import { PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";
import { getSiteSettings } from "@/lib/site-settings";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  getRazorpayKeyId,
  verifyPaidOrder,
  type RazorpayOrder,
} from "@/lib/razorpay";

// The QR "shop unlock" is the same one buyer plan as the listing unlock: paid once, on either, it opens every shop
// and every listing. The partner whose QR was used gets the same share (admin setting) and is the buyer's partner from then on.
export async function getAgentShopUnlockFee() {
  return (await getSiteSettings()).unlockPassAmount;
}

export class AgentShopUnlockError extends Error {}

export type ShopViewer = { id: string; role: string } | null | undefined;

/** A shop's listing for its visitors: the exact address only once the shop is open to them. */
export function shopListing(l: NonNullable<Awaited<ReturnType<typeof getAgentByCode>>>["listings"][number], isUnlocked: boolean) {
  return {
    id: l.id,
    slug: l.slug,
    title: l.title,
    description: l.description,
    listingType: l.listingType,
    propertyType: l.propertyType,
    price: l.price,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    areaSqft: l.areaSqft,
    exactAddress: isUnlocked ? l.exactAddress : `${l.masterProperty.locality || "Verified Location"}, ${l.masterProperty.city}`,
    amenities: l.amenities,
    images: l.images.map((img) => ({ id: img.id, url: img.url, order: img.order })),
    masterProperty: { masterId: l.masterProperty.masterId, city: l.masterProperty.city, locality: l.masterProperty.locality },
  };
}

export const maskPhone = (phone: string | null) => (phone ? `${phone.slice(0, 3)}****${phone.slice(-3)}` : "");

/**
 * Checks if a buyer or customer phone has unlocked this agent's shop and properties. Another partner never has: they open
 * one property at a time (partnerUnlock.ts).
 */
export async function isAgentShopUnlocked(
  agentProfileId: string,
  viewer?: ShopViewer,
  customerPhone?: string | null
): Promise<boolean> {
  if (viewer?.role === "AGENT") {
    return Boolean(await prisma.agentProfile.findFirst({ where: { id: agentProfileId, userId: viewer.id }, select: { id: true } }));
  }
  const buyerId = viewer?.id;
  const conditions: { buyerId?: string; customerPhone?: string }[] = [];

  if (buyerId) {
    conditions.push({ buyerId });
  }

  if (customerPhone) {
    const cleanPhone = customerPhone.replace(/[^0-9]/g, "").slice(-10);
    if (cleanPhone) {
      conditions.push({ customerPhone: cleanPhone });
    }
  }

  if (conditions.length === 0) {
    return false;
  }

  const existing = await prisma.agentShopUnlock.findFirst({
    where: {
      agentId: agentProfileId,
      OR: conditions,
    },
  });
  if (existing) return true;

  // A buyer who paid once anywhere opens every shop; so does one whose buyer request this
  // partner accepted — that is what the partner's shop link is for.
  if (buyerId) {
    const [paid, accepted] = await Promise.all([
      buyerHasPaidAccess(buyerId),
      prisma.buyerInterestAcceptance.findFirst({
        where: { agentId: agentProfileId, interest: { buyerId } },
        select: { id: true },
      }),
    ]);
    if (paid || accepted) return true;
  }

  return false;
}

/**
 * Creates the Razorpay order for unlocking an Agent's shop & inventory.
 */
export async function createAgentShopUnlockOrder(
  agentCode: string,
  viewer?: ShopViewer,
  customerPhone?: string | null
): Promise<{
  alreadyUnlocked: boolean;
  order: RazorpayOrder | null;
  keyId: string | null;
  amount: number;
  agentCode: string;
}> {
  const code = agentCode.trim().toUpperCase();
  const agent = await prisma.agentProfile.findFirst({
    where: { agentCode: code },
    select: { id: true, agentCode: true },
  });

  if (!agent) {
    throw new AgentShopUnlockError("Channel Partner not found");
  }

  const fee = await getAgentShopUnlockFee();
  const alreadyUnlocked = await isAgentShopUnlocked(agent.id, viewer, customerPhone);
  if (!alreadyUnlocked && viewer?.role === "AGENT") {
    throw new AgentShopUnlockError(`Partners do not pay for a whole shop. Open the property your buyer likes for ₹${PARTNER_UNLOCK_FEE}.`);
  }
  if (alreadyUnlocked) {
    return {
      alreadyUnlocked: true,
      order: null,
      keyId: null,
      amount: fee,
      agentCode: code,
    };
  }

  if (!isRazorpayConfigured()) {
    throw new AgentShopUnlockError("Online payment is not set up yet. Please try again later.");
  }
  const keyId = getRazorpayKeyId();

  const receipt = `shop_${code}_${Date.now()}`;
  const order = await createRazorpayOrder(fee, receipt);

  return {
    alreadyUnlocked: false,
    order,
    keyId,
    amount: fee,
    agentCode: code,
  };
}

/**
 * Verifies the Razorpay payment, records the unlock and credits the partner's share.
 */
export async function verifyAndUnlockAgentShop(input: {
  agentCode: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  buyerId?: string | null;
  customerPhone?: string | null;
}) {
  const code = input.agentCode.trim().toUpperCase();
  const agent = await prisma.agentProfile.findFirst({
    where: { agentCode: code },
    select: { id: true, agentCode: true, status: true, primeStatus: true, user: { select: { id: true, phone: true, email: true } } },
  });

  if (!agent) {
    throw new AgentShopUnlockError("Channel Partner not found");
  }

  const settings = await getSiteSettings();
  const fee = settings.unlockPassAmount;

  // Always verify the payment: there is no unpaid path.
  if (!input.razorpayOrderId || !input.razorpayPaymentId || !input.razorpaySignature) {
    throw new AgentShopUnlockError("Missing payment credentials");
  }
  const isValid = await verifyPaidOrder({
    orderId: input.razorpayOrderId,
    paymentId: input.razorpayPaymentId,
    signature: input.razorpaySignature,
    amountRupees: fee,
    receiptPrefix: `shop_${code}_`,
  });
  if (!isValid) {
    throw new AgentShopUnlockError("Invalid payment signature");
  }
  // One payment unlocks once, however often this is replayed.
  const dup = await prisma.agentShopUnlock.findFirst({ where: { razorpayPaymentId: input.razorpayPaymentId } });
  if (dup) return dup;

  const cleanPhone = input.customerPhone
    ? input.customerPhone.replace(/[^0-9]/g, "").slice(-10)
    : null;

  // Record the unlock and, in one transaction, credit the partner's share to their wallet.
  const { agentSplit } = computeSplit(fee, settings.unlockAgentSplitPercent);
  const autoCredit = await canAutoCredit("UNLOCK_SPLIT", agent.id);

  const attaches = agent.status === "APPROVED" && agent.primeStatus;
  const buyer = input.buyerId && attaches ? await prisma.user.findFirst({ where: { id: input.buyerId, role: "BUYER" }, select: { id: true, name: true } }) : null;
  const before = buyer ? await partnerOfBuyer(buyer.id).catch(() => null) : null;
  const unlock = await prisma.agentShopUnlock.create({
    data: {
      agentId: agent.id,
      buyerId: input.buyerId || null,
      customerPhone: cleanPhone,
      amount: fee,
      razorpayOrderId: input.razorpayOrderId || null,
      razorpayPaymentId: input.razorpayPaymentId || null,
    },
  });

  const credited = autoCredit && agentSplit > 0;
  if (credited) {
    await prisma.$transaction([
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: agent.id,
          type: "UNLOCK_SPLIT",
          amount: agentSplit,
          refId: unlock.id,
          note: `${settings.unlockAgentSplitPercent}% of ₹${fee} shop QR unlock`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: agent.id },
        data: { walletBalance: { increment: agentSplit } },
      }),
    ]);
  }

  // The payment is saved by now: a failed message must not turn it into an error for the buyer.
  if (buyer) await buyerPaidOnQr(buyer.id, agent.id, before, unlock.createdAt).catch((e) => console.error("partner change after a QR payment failed", e));
  const title = buyer ? "New buyer from your QR code" : "Shop unlocked";
  const text = `${buyer?.name ?? "A customer"} paid on your QR code.${buyer ? " You are their channel partner now. Open Buyer Leads and call them." : ""}${credited ? ` ₹${agentSplit} has been credited to your wallet.` : ""}`;
  await sendPushToUser(agent.user.id, { title, body: text }, { type: "buyer-assigned" }).catch(() => {});
  await notifyUser(agent.user, text, title).catch(() => {});

  return unlock;
}
