import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { computeBrokerage } from "@/lib/commission";
import { getSiteSettings } from "@/lib/site-settings";
import { chatPair, BroadcastServiceError } from "@/lib/broadcast";
import { canMoveDeal } from "@/lib/b2b";
import { tellPartner } from "@/lib/b2bNotice";
import { dealReason } from "@/lib/statusReason";
import type { Deal, DealStatus, PaymentMode, Prisma } from "@/generated/prisma";

/** `message` is a code; [dealErrorText] is what a partner reads. */
export class DealServiceError extends Error {}

const ERROR_TEXT: Record<string, string> = {
  validation: "Enter the deal value in rupees, up to ₹214 crore.",
  noBroadcast: "Start the deal from the chat of a requirement.",
  notParticipant: "This deal can start after the partner answers the requirement.",
  dealExists: "You two already have an open deal for this requirement.",
  tokenAmount: "Enter the token amount. It cannot be more than the deal value.",
  notFound: "This deal was not found.",
  ourTeam: "Our team confirms the registry. The commission then goes to both wallets.",
  notAllowed: "This deal cannot move to that stage now.",
  changed: "This deal was just changed. Open it again.",
};
export const dealErrorText = (code: string) => ERROR_TEXT[code] ?? "Something went wrong. Please try again.";

export type RecordDealInput = {
  dealValue: number;
  buyerAgentId?: string | null;
  sellerAgentId?: string | null;
  paymentMode: PaymentMode;
  note?: string | null;
};

// One-click Master Commission Calculator, brokerage half — §3.12/§3.14. 1%
// each side, credited 100% to the respective agent (no company cut on this
// line, confirmed against the source doc's §6 ambiguity).
export async function recordDeal(input: RecordDealInput) {
  if (!Number.isFinite(input.dealValue) || input.dealValue <= 0) {
    throw new DealServiceError("validation");
  }
  if (!input.buyerAgentId && !input.sellerAgentId) {
    throw new DealServiceError("noAgents");
  }

  const [buyerAgent, sellerAgent] = await Promise.all([
    input.buyerAgentId
      ? prisma.agentProfile.findUnique({
          where: { id: input.buyerAgentId },
          include: { user: { select: { id: true, phone: true, email: true } } },
        })
      : null,
    input.sellerAgentId
      ? prisma.agentProfile.findUnique({
          where: { id: input.sellerAgentId },
          include: { user: { select: { id: true, phone: true, email: true } } },
        })
      : null,
  ]);
  if (input.buyerAgentId && !buyerAgent) throw new DealServiceError("buyerAgentNotFound");
  if (input.sellerAgentId && !sellerAgent) throw new DealServiceError("sellerAgentNotFound");

  const settings = await getSiteSettings();
  const buyerCommission = buyerAgent ? computeBrokerage(input.dealValue, settings.brokeragePercent) : null;
  const sellerCommission = sellerAgent ? computeBrokerage(input.dealValue, settings.brokeragePercent) : null;

  const buyerAuto = !!buyerAgent && (await canAutoCredit("BROKERAGE", buyerAgent.id));
  const sellerAuto = !!sellerAgent && (await canAutoCredit("BROKERAGE", sellerAgent.id));

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.deal.create({
      data: {
        dealValue: input.dealValue,
        buyerAgentId: input.buyerAgentId || null,
        sellerAgentId: input.sellerAgentId || null,
        buyerCommission,
        sellerCommission,
        // Brokerage is credited right here, so the registry-stage payout in
        // advanceDealStage must never pay this deal a second time.
        commissionDistributed: true,
        status: "CLOSED",
        paymentMode: input.paymentMode,
        note: input.note?.trim() || null,
      },
    }),
  ];

  if (buyerAgent && buyerCommission && buyerAuto) {
    ops.push(
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: buyerAgent.id,
          type: "BROKERAGE",
          amount: buyerCommission,
          note: `${settings.brokeragePercent}% buyer-side brokerage on ₹${input.dealValue.toLocaleString("en-IN")} deal`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: buyerAgent.id },
        data: { walletBalance: { increment: buyerCommission } },
      })
    );
  }
  if (sellerAgent && sellerCommission && sellerAuto) {
    ops.push(
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: sellerAgent.id,
          type: "BROKERAGE",
          amount: sellerCommission,
          note: `${settings.brokeragePercent}% seller-side brokerage on ₹${input.dealValue.toLocaleString("en-IN")} deal`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: sellerAgent.id },
        data: { walletBalance: { increment: sellerCommission } },
      })
    );
  }

  const [deal] = (await prisma.$transaction(ops)) as [Deal, ...unknown[]];

  if (buyerAgent && buyerCommission && buyerAuto) {
    await notifyUser(
      buyerAgent.user,
      `You earned ₹${buyerCommission} (${settings.brokeragePercent}% buyer-side brokerage) on a ₹${input.dealValue.toLocaleString("en-IN")} deal. It's now in your wallet.`,
      "Brokerage commission credited"
    );
  }
  if (sellerAgent && sellerCommission && sellerAuto) {
    await notifyUser(
      sellerAgent.user,
      `You earned ₹${sellerCommission} (${settings.brokeragePercent}% seller-side brokerage) on a ₹${input.dealValue.toLocaleString("en-IN")} deal. It's now in your wallet.`,
      "Brokerage commission credited"
    );
  }

  return deal;
}

/** Deals whose commission is settled. The partners' own deals join after our team confirms the registry. */
export async function getDealHistory() {
  return prisma.deal.findMany({
    where: { commissionDistributed: true },
    include: {
      buyerAgent: { select: { agentCode: true, user: { select: { name: true } } } },
      sellerAgent: { select: { agentCode: true, user: { select: { name: true } } } },
    },
    orderBy: { dealDate: "desc" },
    take: 100,
  });
}

const PARTNER = { select: { id: true, userId: true, agentCode: true, user: { select: { name: true, phone: true } } } } as const;
const DEAL_INCLUDE = { buyerAgent: PARTNER, sellerAgent: PARTNER, broadcast: { select: { flatSize: true, txnType: true, society: true } } } as const;
type B2BDeal = Prisma.DealGetPayload<{ include: typeof DEAL_INCLUDE }>;

/** Deals recorded by the admin in the past were paid at once but kept the first stage. */
const settledStatus = (d: Pick<Deal, "status" | "commissionDistributed">): DealStatus => (d.commissionDistributed && d.status === "ACTIVE" ? "CLOSED" : d.status);

const withReason = (d: B2BDeal) => {
  const status = settledStatus(d);
  return { ...d, status, statusReason: dealReason({ status }) };
};

/** Tells both partners, except the one who did it. */
async function tellDealPartners(deal: B2BDeal, title: string, body: string, exceptAgentId?: string) {
  await Promise.all(
    [deal.buyerAgent, deal.sellerAgent].map((p) => p && p.id !== exceptAgentId && tellPartner(p, title, body, "/agent/broadcast#deals", { type: "deal" })),
  );
}

export type CreateB2BDealInput = {
  broadcastId: string;
  agentId: string;
  otherAgentId: string;
  dealValue: number;
  propertyTitle?: string | null;
  note?: string | null;
};

// PDF 1 Page 11 & PDF 2 Page 11: 10% platform deduction, the rest shared 50-50 by the two partners of a requirement.
export async function createB2BDeal(input: CreateB2BDealInput) {
  if (!Number.isInteger(input.dealValue) || input.dealValue <= 0 || input.dealValue > 2_147_483_647) throw new DealServiceError("validation");
  if (!input.broadcastId) throw new DealServiceError("noBroadcast");
  const { agentId, otherAgentId } = input;
  const broadcast = await chatPair(input.broadcastId, agentId, otherAgentId).catch((e) => {
    throw e instanceof BroadcastServiceError ? new DealServiceError(e.message) : e;
  });

  const open = await prisma.deal.findFirst({
    where: { broadcastId: broadcast.id, status: { notIn: ["CLOSED", "CANCELLED"] }, OR: [{ buyerAgentId: agentId, sellerAgentId: otherAgentId }, { buyerAgentId: otherAgentId, sellerAgentId: agentId }] },
    select: { id: true },
  });
  if (open) throw new DealServiceError("dealExists");

  // The poster brings the buyer or tenant, unless they posted a property to sell or rent out.
  const poster = broadcast.agentId;
  const answered = poster === agentId ? otherAgentId : agentId;
  const posterHasProperty = broadcast.txnType === "SELL" || broadcast.txnType === "LETOUT";

  // The brokerage comes from our settings (both sides), never from the partner's request.
  const settings = await getSiteSettings();
  const totalCommission = Math.round(input.dealValue * ((settings.brokeragePercent * 2) / 100));
  const platformPercent = 10;
  const platformCommission = Math.round(totalCommission * (platformPercent / 100));
  const buyerCommission = Math.round((totalCommission - platformCommission) / 2);

  const deal = await prisma.deal.create({
    data: {
      dealValue: input.dealValue,
      propertyTitle: input.propertyTitle?.trim().slice(0, 180) || [broadcast.flatSize, broadcast.society].filter(Boolean).join(", "),
      broadcastId: broadcast.id,
      buyerAgentId: posterHasProperty ? answered : poster,
      sellerAgentId: posterHasProperty ? poster : answered,
      totalCommission,
      platformPercent,
      platformCommission,
      buyerCommission,
      sellerCommission: totalCommission - platformCommission - buyerCommission,
      note: input.note?.trim() || null,
    },
    include: DEAL_INCLUDE,
  });
  await tellDealPartners(deal, "New deal with you", `A partner started a deal for "${deal.propertyTitle}" at ₹${deal.dealValue.toLocaleString("en-IN")}.`, agentId);
  return withReason(deal);
}

/**
 * Moves a deal: ACTIVE -> TOKEN_RECEIVED -> AGREEMENT_DONE -> REGISTRY_COMPLETED -> CLOSED, or CANCELLED.
 * `agentId` is the partner who does it (only on their own deal); null is our team. The registry pays both wallets, once.
 */
export async function advanceDealStage(dealId: string, to: DealStatus, agentId: string | null, tokenAmount?: number) {
  const deal = await prisma.deal.findUnique({ where: { id: dealId }, include: DEAL_INCLUDE });
  if (!deal || (agentId && deal.buyerAgentId !== agentId && deal.sellerAgentId !== agentId)) throw new DealServiceError("notFound");
  const from = settledStatus(deal);
  if (agentId && (to === "REGISTRY_COMPLETED" || to === "CLOSED")) throw new DealServiceError("ourTeam");
  if (!canMoveDeal(agentId ? "PARTNER" : "ADMIN", from, to)) throw new DealServiceError("notAllowed");

  const now = new Date();
  const pay = to === "REGISTRY_COMPLETED";
  const data: Prisma.DealUpdateManyMutationInput = { status: to };
  if (to === "TOKEN_RECEIVED") {
    if (!Number.isInteger(tokenAmount) || tokenAmount! <= 0 || tokenAmount! > deal.dealValue) throw new DealServiceError("tokenAmount");
    data.tokenAmount = tokenAmount;
    data.tokenDate = now;
  } else if (to === "AGREEMENT_DONE") data.agreementDate = now;
  else if (pay) {
    data.registryDate = now;
    data.commissionDistributed = true;
  }

  const sides = pay
    ? await Promise.all(
        ([[deal.buyerAgent, deal.buyerCommission], [deal.sellerAgent, deal.sellerCommission]] as const).map(async ([partner, amount]) =>
          partner && amount && (await canAutoCredit("DEAL_PROFIT_SHARE", partner.id)) ? { partner, amount } : null,
        ),
      )
    : [];

  await prisma.$transaction(async (tx) => {
    // Two taps at once: only the first one finds the deal in the old stage.
    const moved = await tx.deal.updateMany({ where: { id: dealId, status: deal.status, commissionDistributed: deal.commissionDistributed }, data });
    if (moved.count === 0) throw new DealServiceError("changed");
    for (const side of sides) {
      if (!side) continue;
      await tx.commissionLedgerEntry.create({
        data: { agentId: side.partner.id, type: "DEAL_PROFIT_SHARE", amount: side.amount, refId: dealId, note: `45% B2B deal commission for registry on "${deal.propertyTitle || "Property Deal"}"` },
      });
      await tx.agentProfile.update({ where: { id: side.partner.id }, data: { walletBalance: { increment: side.amount } } });
    }
  });

  const name = `"${deal.propertyTitle || "Property deal"}"`;
  if (pay) {
    await Promise.all(
      sides.map((side) => side && tellPartner(side.partner, "Commission credited", `The registry of ${name} is confirmed. ₹${side.amount.toLocaleString("en-IN")} is in your wallet.`, "/agent/broadcast#deals", { type: "deal" })),
    );
  } else {
    const what: Partial<Record<DealStatus, string>> = {
      TOKEN_RECEIVED: `Token of ₹${(tokenAmount ?? 0).toLocaleString("en-IN")} received for ${name}.`,
      AGREEMENT_DONE: `The agreement of ${name} is signed. Our team will confirm the registry.`,
      CANCELLED: `The deal for ${name} was cancelled.`,
      CLOSED: `The deal for ${name} is complete.`,
    };
    await tellDealPartners(deal, "Deal update", what[to] ?? `The deal for ${name} was updated.`, agentId ?? undefined);
  }
  return withReason(await prisma.deal.findUniqueOrThrow({ where: { id: dealId }, include: DEAL_INCLUDE }));
}

export async function getDealsForAgent(agentProfileId: string) {
  const deals = await prisma.deal.findMany({
    where: { OR: [{ buyerAgentId: agentProfileId }, { sellerAgentId: agentProfileId }] },
    include: DEAL_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
  return deals.map(withReason);
}

/** For our team: every deal made between two partners, the ones waiting for the registry first. */
export async function getB2BDeals() {
  const deals = await prisma.deal.findMany({ where: { broadcastId: { not: null } }, include: DEAL_INCLUDE, orderBy: { updatedAt: "desc" }, take: 200 });
  return deals.map(withReason).sort((a, b) => Number(b.status === "AGREEMENT_DONE") - Number(a.status === "AGREEMENT_DONE"));
}

export type RecordRentalDealInput = {
  propertyId: string;
  agentId: string;
  rentAmount: number;
  tenantName?: string | null;
  tenantPhone?: string | null;
  paymentMode?: PaymentMode;
  note?: string | null;
};

// Automatic rental brokerage when an owner rents their property through a channel partner.
// Awards 1 month's rent (100% of monthly rent) directly to the channel partner's wallet.
export async function recordRentalDeal(input: RecordRentalDealInput) {
  if (!Number.isFinite(input.rentAmount) || input.rentAmount <= 0) {
    throw new DealServiceError("validation");
  }

  const [property, agent] = await Promise.all([
    prisma.property.findUnique({
      where: { id: input.propertyId },
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
      },
    }),
    prisma.agentProfile.findUnique({
      where: { id: input.agentId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
    }),
  ]);

  if (!property) throw new DealServiceError("propertyNotFound");
  if (!agent) throw new DealServiceError("agentNotFound");

  // Standard rental brokerage = 1 month's rent
  const commissionAmount = Math.round(input.rentAmount);
  const rentalAuto = await canAutoCredit("BROKERAGE", agent.id);

  const ops: Prisma.PrismaPromise<unknown>[] = [
    // 1. Record Deal
    prisma.deal.create({
      data: {
        dealValue: input.rentAmount,
        propertyTitle: property.title,
        sellerAgentId: agent.id,
        sellerCommission: commissionAmount,
        totalCommission: commissionAmount,
        commissionDistributed: true,
        paymentMode: input.paymentMode ?? "BANK_TRANSFER",
        status: "CLOSED",
        note: `Rental Deal: ${property.title} · 1 Month Brokerage: ₹${commissionAmount.toLocaleString("en-IN")}${input.tenantName ? ` (Tenant: ${input.tenantName})` : ""}`,
      },
    }),
    // 2+3. Ledger entry and wallet credit (skipped when the admin handles this commission by hand)
    ...(rentalAuto
      ? [
          prisma.commissionLedgerEntry.create({
            data: {
              agentId: agent.id,
              type: "BROKERAGE",
              amount: commissionAmount,
              refId: property.id,
              note: `Rental Brokerage for "${property.title}" (1 month rent: ₹${commissionAmount.toLocaleString("en-IN")})${input.tenantName ? ` · Tenant: ${input.tenantName}` : ""}`,
            },
          }),
          prisma.agentProfile.update({
            where: { id: agent.id },
            data: { walletBalance: { increment: commissionAmount } },
          }),
        ]
      : []),
    // 4. Mark property as RENTED and ensure assigned agent is recorded
    prisma.property.update({
      where: { id: property.id },
      data: {
        status: "RENTED",
        assignedAgentId: agent.id,
      },
    }),
  ];

  const [deal] = (await prisma.$transaction(ops)) as [Deal, ...unknown[]];

  // 5. Notify the channel partner immediately
  if (rentalAuto) await notifyUser(
    agent.user,
    `Congratulations! Property "${property.title}" has been rented via your network. Rental brokerage of ₹${commissionAmount.toLocaleString("en-IN")} (1 month rent) has been credited directly to your wallet.`,
    "Rental Brokerage Credited"
  );

  return deal;
}

export type AdminCommissionLedgerFilters = {
  agentId?: string;
  type?: import("@/generated/prisma").CommissionType;
  take?: number;
  skip?: number;
};

// Master ledger query for Admin console to see all commissions paid to all agents
export async function getAdminCommissionLedger(filters?: AdminCommissionLedgerFilters) {
  const where: Prisma.CommissionLedgerEntryWhereInput = {};
  if (filters?.agentId) where.agentId = filters.agentId;
  if (filters?.type) where.type = filters.type;

  const [entries, totalCount, totalsByType, grandTotal, totalWallets] = await Promise.all([
    prisma.commissionLedgerEntry.findMany({
      where,
      include: {
        agent: {
          select: {
            id: true,
            agentCode: true,
            shopName: true,
            user: { select: { name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: filters?.take ?? 100,
      skip: filters?.skip ?? 0,
    }),
    prisma.commissionLedgerEntry.count({ where }),
    prisma.commissionLedgerEntry.groupBy({
      by: ["type"],
      _sum: { amount: true },
    }),
    prisma.commissionLedgerEntry.aggregate({
      _sum: { amount: true },
    }),
    prisma.agentProfile.aggregate({
      _sum: { walletBalance: true },
    }),
  ]);

  return {
    entries,
    totalCount,
    totalsByType,
    grandTotal: grandTotal._sum.amount ?? 0,
    totalWallets: totalWallets._sum.walletBalance ?? 0,
  };
}
