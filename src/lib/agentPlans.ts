import { prisma } from "@/lib/prisma";
import type { AgentPlanTier } from "@/generated/prisma";
import { getSiteSettings } from "@/lib/site-settings";

export interface AgentPlanDefinition {
  id: string;
  name: string;
  tier: AgentPlanTier;
  price: number;
  durationDays: number;
  months: number;
  splitPercent: number;
  referralAmount: number;
  companyAmount: number;
  listingLimit: number;
}

/** The one Channel Partner plan. Its price is the admin setting agentPrimePlanPrice. */
const AGENT_PLAN_ID = "plan-agent-prime";
// Sold before there was one plan. The rows stay for old subscriptions but can no longer be bought.
const OLD_AGENT_PLAN_IDS = ["plan-agent-basic", "plan-agent-basic-3m", "plan-agent-prime-3m"];

export async function ensureAgentPlan() {
  const { agentPrimePlanPrice } = await getSiteSettings();
  const data = { name: "Channel Partner Plan", role: "AGENT" as const, price: agentPrimePlanPrice, durationDays: 30, listingLimit: 999999, active: true };
  await prisma.plan.updateMany({ where: { id: { in: OLD_AGENT_PLAN_IDS }, active: true }, data: { active: false } });
  return prisma.plan.upsert({ where: { id: AGENT_PLAN_ID }, create: { id: AGENT_PLAN_ID, ...data }, update: data });
}

/** The plans a partner can buy, with the share of the partner who referred them. */
export async function getAgentPlans(): Promise<AgentPlanDefinition[]> {
  const [settings] = await Promise.all([getSiteSettings(), ensureAgentPlan()]);

  const dbPlans = await prisma.plan.findMany({
    where: { role: { in: ["AGENT", "BOTH"] }, active: true },
    orderBy: [{ durationDays: "asc" }, { price: "asc" }],
  });

  const splitPercent = settings.agentPlanSplitPercent ?? 50;

  return dbPlans.map((p) => {
    const referralAmount = Math.round(p.price * (splitPercent / 100));
    return {
      id: p.id,
      name: p.name,
      tier: "PRIME",
      price: p.price,
      durationDays: p.durationDays ?? 30,
      months: Math.max(1, Math.round((p.durationDays ?? 30) / 30)),
      splitPercent,
      referralAmount,
      companyAmount: p.price - referralAmount,
      listingLimit: p.listingLimit,
    };
  });
}

/**
 * Register or update an Agent's UPI / Google Pay Auto-Pay Mandate
 * (PDF 2 Page 1: Wallet insufficient balance fallback).
 */
export async function setAgentAutoPayMandate(agentProfileId: string, mandateVpa: string) {
  const cleanVpa = mandateVpa.trim();
  if (!cleanVpa || !cleanVpa.includes("@")) {
    throw new Error("Invalid UPI VPA format for Auto-Pay mandate");
  }

  return prisma.agentProfile.update({
    where: { id: agentProfileId },
    data: {
      autoPayMandate: cleanVpa,
      autoPayActive: true,
    },
  });
}

/**
 * Retrieve comprehensive agent subscription status including:
 * - Days remaining to renewal
 * - 5-day renewal warning alert status
 * - Auto-Pay mandate details
 * - Visibility pushback status (unrenewed penalty)
 */
export async function getAgentSubscriptionStatus(agentProfileId: string) {
  const [agent, { agentPrimePlanPrice }] = await Promise.all([
    prisma.agentProfile.findUnique({
      where: { id: agentProfileId },
      include: {
        user: {
          include: {
            subscriptions: {
              where: { status: "ACTIVE" },
              include: { plan: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
      },
    }),
    getSiteSettings(),
  ]);
  if (!agent) return null;

  const currentSub = agent.user.subscriptions[0] ?? null;
  const now = new Date();
  let daysRemaining = 0;
  let renewalAlertActive = false;

  if (currentSub?.endDate) {
    const diffMs = currentSub.endDate.getTime() - now.getTime();
    daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    // PDF 2 Page 1: 5 days pehle hi renewal alert show aa jayega
    if (daysRemaining <= 5 && agent.walletBalance < agentPrimePlanPrice) {
      renewalAlertActive = true;
    }
  }

  return {
    agentCode: agent.agentCode,
    primeStatus: agent.primeStatus,
    planTier: agent.planTier,
    visibilityDeprioritized: agent.visibilityDeprioritized,
    walletBalance: agent.walletBalance,
    autoPayActive: agent.autoPayActive,
    autoPayMandate: agent.autoPayMandate,
    currentSubscription: currentSub
      ? {
          id: currentSub.id,
          planName: currentSub.plan.name,
          planPrice: currentSub.plan.price,
          startDate: currentSub.startDate,
          endDate: currentSub.endDate,
        }
      : null,
    daysRemaining,
    renewalAlertActive,
  };
}

export type AgentPrimeExpiryItem = {
  agentId: string;
  userId: string;
  agentCode: string | null;
  name: string;
  shopName: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  primeStatus: boolean;
  planTier: AgentPlanTier;
  walletBalance: number;
  autoPayActive: boolean;
  autoPayMandate: string | null;
  visibilityDeprioritized: boolean;
  status: "EXPIRED" | "CRITICAL" | "EXPIRING_SOON" | "ACTIVE" | "INACTIVE";
  daysRemaining: number;
  expiryDate: Date | null;
  planName: string | null;
  planPrice: number | null;
};

/**
 * Returns all Channel Partners sorted by nearest Prime expiry first.
 * Whoever's Prime is expiring soonest or already expired surfaces to the top.
 */
export async function getAllAgentsPrimeExpiryStatus(options?: {
  filter?: "all" | "expired" | "critical" | "active";
  search?: string;
  sortBy?: "expiring_first" | "latest_first" | "wallet_asc";
}): Promise<AgentPrimeExpiryItem[]> {
  const { agentPrimePlanPrice } = await getSiteSettings();
  const agents = await prisma.agentProfile.findMany({
    where: { status: "APPROVED" },
    include: {
      user: {
        include: {
          subscriptions: {
            where: { status: "ACTIVE" },
            include: { plan: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const now = new Date();

  const items: AgentPrimeExpiryItem[] = agents.map((agent) => {
    const currentSub = agent.user.subscriptions[0] ?? null;
    let daysRemaining = -999;
    let expiryDate: Date | null = null;
    let status: AgentPrimeExpiryItem["status"] = "INACTIVE";

    if (currentSub?.endDate) {
      expiryDate = currentSub.endDate;
      const diffMs = currentSub.endDate.getTime() - now.getTime();
      daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (daysRemaining <= 0 || !agent.primeStatus) {
        status = "EXPIRED";
      } else if (daysRemaining <= 5) {
        status = "CRITICAL";
      } else if (daysRemaining <= 15) {
        status = "EXPIRING_SOON";
      } else {
        status = "ACTIVE";
      }
    } else if (agent.primeStatus) {
      status = "ACTIVE";
      daysRemaining = 30;
    } else {
      status = agent.agentCode ? "EXPIRED" : "INACTIVE";
      daysRemaining = -1;
    }

    return {
      agentId: agent.id,
      userId: agent.userId,
      agentCode: agent.agentCode,
      name: agent.user.name,
      shopName: agent.shopName,
      phone: agent.user.phone,
      email: agent.user.email,
      city: agent.city,
      primeStatus: agent.primeStatus,
      planTier: agent.planTier,
      walletBalance: agent.walletBalance,
      autoPayActive: agent.autoPayActive,
      autoPayMandate: agent.autoPayMandate,
      visibilityDeprioritized: agent.visibilityDeprioritized,
      status,
      daysRemaining,
      expiryDate,
      planName: currentSub?.plan.name ?? "Channel Partner Plan",
      planPrice: agentPrimePlanPrice,
    };
  });

  // Filtering
  let filtered = items;
  if (options?.filter === "expired") {
    filtered = filtered.filter((i) => i.status === "EXPIRED" || i.status === "INACTIVE");
  } else if (options?.filter === "critical") {
    filtered = filtered.filter((i) => i.status === "CRITICAL" || i.status === "EXPIRED");
  } else if (options?.filter === "active") {
    filtered = filtered.filter((i) => i.status === "ACTIVE" || i.status === "EXPIRING_SOON");
  }

  // Search
  if (options?.search) {
    const q = options.search.toLowerCase().trim();
    filtered = filtered.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.shopName && i.shopName.toLowerCase().includes(q)) ||
        (i.agentCode && i.agentCode.toLowerCase().includes(q)) ||
        (i.phone && i.phone.includes(q)) ||
        (i.city && i.city.toLowerCase().includes(q))
    );
  }

  // Sorting: Default is expiring_first (lowest days remaining first!)
  const sortBy = options?.sortBy ?? "expiring_first";
  if (sortBy === "expiring_first") {
    filtered.sort((a, b) => a.daysRemaining - b.daysRemaining);
  } else if (sortBy === "latest_first") {
    filtered.sort((a, b) => b.daysRemaining - a.daysRemaining);
  } else if (sortBy === "wallet_asc") {
    filtered.sort((a, b) => a.walletBalance - b.walletBalance);
  }

  return filtered;
}
