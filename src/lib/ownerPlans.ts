import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";

/** The one owner plan: one property, live for 30 days. Its price is the admin setting basicListingFee. */
export const OWNER_PLAN_ID = "plan-owner-basic";

/** Keeps that plan in the database at the current price, and switches off free plans and the old 3-month one. */
export async function ensureOwnerPlan() {
  const { basicListingFee } = await getSiteSettings();
  await prisma.plan.updateMany({
    where: { active: true, OR: [{ id: "plan-owner-gold" }, { price: 0, role: { in: ["OWNER", "BOTH"] } }] },
    data: { active: false },
  });
  const data = { name: "Owner Listing Plan (1 Month)", role: "OWNER" as const, price: basicListingFee, durationDays: 30, listingLimit: 1, active: true };
  return prisma.plan.upsert({ where: { id: OWNER_PLAN_ID }, create: { id: OWNER_PLAN_ID, leadLimit: 10, ...data }, update: data });
}

export async function getOwnerPlans() {
  await ensureOwnerPlan();
  return prisma.plan.findMany({
    where: { role: { in: ["OWNER", "BOTH"] }, active: true, price: { gt: 0 } },
    orderBy: { price: "asc" },
  });
}
