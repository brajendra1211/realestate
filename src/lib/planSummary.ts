import { prisma } from "@/lib/prisma";
import { buyerHasPaidAccess } from "@/lib/access";
import { getAgentPlans, getAgentSubscriptionStatus } from "@/lib/agentPlans";
import { getListingFee } from "@/lib/listingRequest";
import { getSiteSettings } from "@/lib/site-settings";
import { isTakenDown } from "@/lib/statusReason";
import type { AgentListing, ListingRequest } from "@/generated/prisma";

/**
 * One plain answer per thing a person has: do I have to pay now, is my plan running (and till when), or is there
 * nothing to pay. The app shows these cards as they are, so every screen says the same thing.
 */
export type PlanState = "PAY" | "ACTIVE" | "FREE" | "WAIT" | "ENDED";

export type PlanCard = {
  state: PlanState;
  title: string;
  lines: string[];
  action?: { label: string; to: "agentPlan" | "myProperty" | "payments" | "search" | "link"; path?: string };
  /** A payment page anybody can open and pay on: the app offers "Share payment link" for it. */
  share?: { path: string; message: string };
};

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const daysLeft = (d: Date) => Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000));
const left = (n: number) => `${n} day${n === 1 ? "" : "s"} left`;

type OwnerRow = ListingRequest & {
  agentListing: Pick<AgentListing, "title" | "approvalStatus" | "listingExpiresAt" | "isDelisted" | "statusNote"> | null;
};

/** What the owner owes (or has running) for one property. */
export function ownerPayment(r: OwnerRow, fee: number): { state: PlanState; lines: string[] } {
  const price = `${rupees(fee)} for 30 days`;
  const paid = `${rupees(r.amount)} paid${r.paidAt ? ` on ${day(r.paidAt)}` : ""}.`;
  switch (r.status) {
    case "AWAITING_PAYMENT":
      return { state: "PAY", lines: ["Your property is verified. Pay now to list it.", price] };
    case "SUBMITTED": {
      const l = r.agentListing;
      if (l?.approvalStatus === "PENDING") return { state: "WAIT", lines: [paid, "Our team is checking it. Nothing more to pay."] };
      if (l?.approvalStatus === "REJECTED") return { state: "WAIT", lines: [paid, l.statusNote ? `It was not listed. Reason: ${l.statusNote}` : "It was not listed. Our team will contact you."] };
      if (l && isTakenDown(l)) return { state: "WAIT", lines: [paid, l.statusNote ? `Our team has hidden it. Reason: ${l.statusNote}` : "Our team has hidden it. Ask us for the reason from Support."] };
      const until = l?.listingExpiresAt;
      if (!l || l.isDelisted || (until && until.getTime() <= Date.now())) {
        return { state: "ENDED", lines: [paid, until ? `Your plan ended on ${day(until)}.` : "This listing is no longer live."] };
      }
      return { state: "ACTIVE", lines: [paid, until ? `Live till ${day(until)} · ${left(daysLeft(until))}.` : "Your listing is live."] };
    }
    case "DETAILS_PENDING":
      return { state: "WAIT", lines: [paid, "Add your property details to continue."] };
    case "ADMIN_DESK":
      return { state: "WAIT", lines: [paid, "Our team will call you. Nothing more to pay."] };
    case "CANCELLED":
      return { state: "ENDED", lines: ["This request was closed. Nothing to pay."] };
    default:
      return { state: "FREE", lines: ["Nothing to pay now.", `You pay only after a partner verifies your property: ${price}.`] };
  }
}

async function ownerCards(userId: string): Promise<PlanCard[]> {
  const [rows, { fee }] = await Promise.all([
    prisma.listingRequest.findMany({
      where: { userId, status: { not: "CANCELLED" } },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { agentListing: { select: { title: true, approvalStatus: true, listingExpiresAt: true, isDelisted: true, statusNote: true } } },
    }),
    getListingFee(),
  ]);
  return rows.map((r) => {
    const p = ownerPayment(r, fee);
    return {
      ...p,
      title: r.agentListing?.title ?? `${r.purpose === "SELL" ? "Sell" : "Rent out"}: ${[r.locality, r.city].filter(Boolean).join(", ")}`,
      action: { label: p.state === "PAY" ? "Pay now" : "Open my property", to: "myProperty" as const },
      ...(p.state === "PAY"
        ? { share: { path: `/pay/${r.id}?k=${r.statusToken}`, message: `Please pay the listing fee for my property (${[r.locality, r.city].filter(Boolean).join(", ")}) here:` } }
        : {}),
    };
  });
}

async function buyerCards(userId: string): Promise<PlanCard[]> {
  const [me, access, unlocks, shops, settings] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }),
    buyerHasPaidAccess(userId),
    prisma.propertyUnlock.findMany({ where: { buyerId: userId, amount: { gt: 0 } }, select: { amount: true, createdAt: true } }),
    prisma.agentShopUnlock.findMany({ where: { buyerId: userId, amount: { gt: 0 } }, select: { amount: true, createdAt: true } }),
    getSiteSettings(),
  ]);
  const payments = [...unlocks, ...shops].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const cards: PlanCard[] = [
    access && payments.length
      ? {
          state: "ACTIVE",
          title: "Full access to properties",
          lines: [
            `You paid ${rupees(payments.reduce((s, p) => s + p.amount, 0))} (first on ${day(payments[0].createdAt)}).`,
            "Open any property and see the address and partner number. Nothing more to pay.",
          ],
          action: { label: "My payments", to: "payments" },
        }
      : {
          state: "FREE",
          title: "Browsing is free",
          lines: [
            "Nothing to pay now.",
            `Pay ${rupees(settings.unlockPassAmount)} only once to see the full address and partner number of every property.`,
          ],
          action: { label: "Find a property", to: "search" },
        },
  ];

  const digits = (me?.phone ?? "").replace(/\D/g, "").slice(-10);
  if (digits.length === 10) {
    const bookings = await prisma.propertyBooking.findMany({
      where: { buyerPhone: { endsWith: digits }, status: { in: ["PENDING", "PAID"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { agentListing: { select: { title: true } } },
    });
    for (const b of bookings) {
      cards.push(
        b.status === "PENDING"
          ? {
              state: "PAY",
              title: `Booking: ${b.agentListing.title}`,
              lines: [`Booking amount ${rupees(b.amount)} is waiting for your payment.`],
              action: { label: `Pay ${rupees(b.amount)}`, to: "link", path: `/book/${b.token}` },
              share: { path: `/book/${b.token}`, message: `Please pay the booking amount of ${rupees(b.amount)} for "${b.agentListing.title}" here:` },
            }
          : {
              state: "ACTIVE",
              title: `Booked: ${b.agentListing.title}`,
              lines: [`${rupees(b.amount)} paid${b.paidAt ? ` on ${day(b.paidAt)}` : ""}.`],
            },
      );
    }
  }
  return cards;
}

async function agentCards(userId: string): Promise<PlanCard[]> {
  const agent = await prisma.agentProfile.findUnique({ where: { userId }, select: { id: true, status: true } });
  if (!agent) return [];
  const [status, plans] = await Promise.all([getAgentSubscriptionStatus(agent.id), getAgentPlans()]);
  if (!status) return [];
  const from = plans.length ? `${rupees(plans[0].price)} per month.` : "";
  const sub = status.currentSubscription;
  const choose = { label: "Pay now", to: "agentPlan" as const };

  if (status.primeStatus && sub?.endDate && sub.endDate.getTime() > Date.now()) {
    const n = daysLeft(sub.endDate);
    const soon = n <= 5;
    return [
      {
        state: soon ? "PAY" : "ACTIVE",
        title: sub.planName,
        lines: [
          `Valid till ${day(sub.endDate)} · ${left(n)}.`,
          soon ? "Renew now so your buzzer does not stop." : "Nothing to pay now. Your buzzer is on.",
        ],
        action: { label: soon ? "Renew now" : "See plans", to: "agentPlan" },
      },
    ];
  }
  if (status.primeStatus && !(sub?.endDate && sub.endDate.getTime() <= Date.now())) {
    return [{ state: "ACTIVE", title: sub?.planName ?? "Partner plan active", lines: ["Nothing to pay now. Your buzzer is on."], action: { label: "See plans", to: "agentPlan" } }];
  }
  if (sub?.endDate && sub.endDate.getTime() <= Date.now()) {
    return [{ state: "PAY", title: "Your plan has ended", lines: [`${sub.planName} ended on ${day(sub.endDate)}.`, `Pay to get buzzers again. ${from}`], action: choose }];
  }
  return [
    {
      state: "PAY",
      title: "No plan yet",
      lines: [
        "You will not get any buzzer without a plan.",
        agent.status === "APPROVED" ? `Pay to activate your partner code. ${from}` : `Upload your documents and pay to get approved. ${from}`,
      ],
      action: choose,
    },
  ];
}

/** The cards for whoever is signed in. A buyer who also listed a property sees both. */
export async function planCardsFor(user: { id: string; role: string }): Promise<PlanCard[]> {
  if (user.role === "AGENT") return agentCards(user.id);
  if (user.role === "OWNER") return ownerCards(user.id);
  if (user.role === "BUYER") return [...(await ownerCards(user.id)), ...(await buyerCards(user.id))];
  return [];
}
