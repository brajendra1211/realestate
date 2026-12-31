import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { dbBudget } from "@/lib/dbBudget";
import { findNearbyAgentsAround } from "@/lib/agentGeo";
import { findAssignedAgentsForLocation } from "@/lib/areaRouting";
import { geocodeWithFallback } from "@/lib/geocode";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { getSiteSettings } from "@/lib/site-settings";
import { buildSpecRows, isPropertyType, stdFieldsFromJson } from "@/lib/propertyTypeSpec";
import { assertBuyRequirement, createBuyRequirement, DispatchServiceError, type BuyRequirementInput } from "@/lib/dispatch";
import { chosenPoint } from "@/lib/places";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";

/**
 * "Post my Rent requirement": the customer fills the whole form and pays once (the fee is the company's).
 * No buzzer: partners around the area get one ordinary alert and see it under "Daily Task"; the first to accept
 * gets the customer's number. It is stored as a DispatchRequest with purpose RENT, status COMPANY while open
 * and MATCHED once a partner took it.
 */

const TASK_RADIUS_KM = 25;
const MAX_PARTNERS = 50;
const MAX_PER_DAY = 5;

export const RENT_TASK_ERROR_TEXT: Record<string, string> = {
  nameRequired: "Please enter your name.",
  cityRequired: "Please tell us the city you want to rent in.",
  phoneRequired: "Please enter your 10-digit mobile number.",
  rentRequirementLimit: "You have already sent a few requirements today. A partner will call you soon.",
  paymentUnavailable: "Payment isn't available right now. Please try again shortly.",
  invalidSignature: "Payment verification failed.",
  notNotified: "This task was not sent to you.",
  notPrime: "Only active Prime partners can accept tasks.",
  alreadyTaken: "Another partner has already accepted this task.",
};

const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

const TIMELINE: Record<string, string> = { IMMEDIATE: "Immediately", "15_DAYS": "Within 15 days", "1_MONTH": "Within 1 month", EXPLORING: "Just exploring" };
const CONTACT_TIME: Record<string, string> = { MORNING: "Morning", AFTERNOON: "Afternoon", EVENING: "Evening", ANYTIME: "Anytime" };

type Details = {
  name: string;
  phone: string;
  city: string;
  locality: string;
  society: string;
  notes: string;
  rows: [string, string][];
};

const asDetails = (j: unknown): Partial<Details> => (j && typeof j === "object" ? (j as Partial<Details>) : {});

async function readForm(buyerId: string, form: Record<string, unknown>) {
  const name = clean(form.name, 80);
  const city = clean(form.city, 80);
  if (!name) throw new DispatchServiceError("nameRequired");
  if (!city) throw new DispatchServiceError("cityRequired");

  const buyer = await prisma.user.findUniqueOrThrow({ where: { id: buyerId }, select: { name: true, phone: true } });
  // A buyer who signed in by email has no number on the account, so the form asks for one.
  const phone = buyer.phone ? "" : clean(form.phone, 20).replace(/\D/g, "").slice(-10);
  if (!buyer.phone && phone.length !== 10) throw new DispatchServiceError("phoneRequired");

  const type = clean(form.propertyType, 30);
  const fields = form.fields && typeof form.fields === "object" ? (form.fields as Record<string, unknown>) : {};
  const budgetLabel = clean(form.budgetLabel, 80);
  const notes = clean(form.notes, 1000);

  // Deposit, maintenance and "bachelors allowed" are what an owner sets, not what a tenant asks for.
  const std = { ...stdFieldsFromJson(fields), societyName: null, securityDeposit: null, maintenanceCharges: null, bachelorFriendly: undefined };
  const rows: [string, string][] = [];
  if (budgetLabel) rows.push(["Rent budget", budgetLabel]);
  if (isPropertyType(type)) {
    for (const r of buildSpecRows(type, std)) rows.push([r.label, r.value.slice(0, 200)]);
  }
  const timeline = TIMELINE[clean(form.timeline, 20)];
  if (timeline) rows.push(["Wants to move in", timeline]);
  const contactTime = CONTACT_TIME[clean(form.contactTime, 20)];
  if (contactTime) rows.push(["Best time to call", contactTime]);

  const details: Details = { name, phone, city, locality: clean(form.locality, 120), society: clean(form.society, 120), notes, rows };
  return { buyer, details, type, budgetLabel, bedrooms: std.bedrooms, budgetMin: num(form.budgetMin), budgetMax: num(form.budgetMax) };
}

async function assertDailyLimit(buyerId: string) {
  const today = await prisma.dispatchRequest.count({
    where: { buyerId, purpose: "RENT", requirementDetails: { not: Prisma.DbNull }, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } },
  });
  if (today >= MAX_PER_DAY) throw new DispatchServiceError("rentRequirementLimit");
}

/** One fee for every Buy or Rent requirement. */
export async function rentRequirementFee() {
  return (await getSiteSettings()).unlockPassAmount;
}

/** Checks the whole form first, so nobody pays for a requirement that would then be refused. */
export async function createRentRequirementOrder(buyerId: string, form: Record<string, unknown>) {
  await readForm(buyerId, form);
  await assertDailyLimit(buyerId);
  if (!isRazorpayConfigured()) throw new DispatchServiceError("paymentUnavailable");
  const fee = await rentRequirementFee();
  const order = await createRazorpayOrder(fee, `rent_${buyerId}_${Date.now()}`);
  if (!order) throw new DispatchServiceError("paymentUnavailable");
  return { order, keyId: process.env.RAZORPAY_KEY_ID ?? null };
}

export async function confirmRentRequirement(
  buyerId: string,
  form: Record<string, unknown>,
  payment: { orderId: string; paymentId: string; signature: string },
) {
  const fee = await rentRequirementFee();
  const valid = await verifyPaidOrder({ ...payment, amountRupees: fee, receiptPrefix: `rent_${buyerId}_` });
  if (!valid) throw new DispatchServiceError("invalidSignature");
  // One paid order makes exactly one requirement, however often this is replayed.
  const already = await prisma.dispatchRequest.findFirst({ where: { razorpayOrderId: payment.orderId } });
  if (already) return already;

  const f = await readForm(buyerId, form);
  const d = f.details;
  // Where the customer wants the home, and where they are now (used if the typed area is not found on the map).
  const area = chosenPoint(form.placePoint) ?? (await geocodeWithFallback([[d.locality, d.city].filter(Boolean).join(", "), d.city]).catch(() => null));
  const latitude = num(form.latitude);
  const longitude = num(form.longitude);

  const task = await prisma.dispatchRequest.create({
    data: {
      buyerId,
      latitude: latitude ?? area?.latitude ?? 0,
      longitude: longitude ?? area?.longitude ?? 0,
      areaLatitude: area?.latitude ?? null,
      areaLongitude: area?.longitude ?? null,
      amount: fee,
      agentSplit: 0,
      companySplit: fee,
      razorpayOrderId: payment.orderId,
      purpose: "RENT",
      status: "COMPANY",
      societyName: [d.society, d.locality, d.city].filter(Boolean).join(", "),
      propertyType: f.type || null,
      bhk: f.bedrooms,
      budgetMin: dbBudget(f.budgetMin),
      budgetMax: dbBudget(f.budgetMax),
      budgetLabel: f.budgetLabel || null,
      requirementDetails: d,
    },
  });

  // The money is taken and the task is saved: a failed alert must not fail the customer's submit.
  await alertPartners(task.id, d, area, latitude != null && longitude != null ? { latitude, longitude } : null).catch((e) =>
    console.error("rent task alert failed", e),
  );
  await notifyUser(
    { ...f.buyer, id: buyerId, email: null },
    "We have your Rent requirement. A verified partner near the area will call you.",
    "We have your Rent requirement",
  ).catch(() => {});
  return task;
}

/** Partners around the area (and in that city) get one ordinary alert. No buzzer. */
async function alertPartners(
  taskId: string,
  d: Details,
  area: { latitude: number; longitude: number } | null,
  here: { latitude: number; longitude: number } | null,
) {
  // The typed area decides; the customer's own GPS only when the area was not found.
  const point = area ?? here;
  const [assigned, nearby, sameCity] = await Promise.all([
    point ? findAssignedAgentsForLocation(point.latitude, point.longitude) : [],
    point ? findNearbyAgentsAround([point], TASK_RADIUS_KM, MAX_PARTNERS) : [],
    prisma.agentProfile.findMany({ where: { city: d.city, status: "APPROVED", primeStatus: true }, select: { id: true }, take: MAX_PARTNERS }),
  ]);
  const ids = [...new Set([...assigned.map((a) => a.agentProfileId), ...nearby.map((a) => a.agentProfileId), ...sameCity.map((a) => a.id)])];
  if (ids.length === 0) return;

  const partners = await prisma.agentProfile.findMany({
    where: { id: { in: ids }, status: "APPROVED", primeStatus: true },
    select: { id: true, userId: true },
  });
  if (partners.length === 0) return;
  await prisma.dispatchNotification.createMany({ data: partners.map((p) => ({ dispatchRequestId: taskId, agentId: p.id, batch: 1 })) });
  const where = [d.locality, d.city].filter(Boolean).join(", ");
  await Promise.all(
    partners.map((p) =>
      sendPushToUser(p.userId, { title: "New task", body: `A customer wants a property on rent in ${where}. Open Daily Task to see the details.` }, { type: "task", taskId }).catch(() => {}),
    ),
  );
}

// --- Buy requirement: the same fee, every time; it still goes to the company's Buy desk ---

export async function createBuyRequirementOrder(input: BuyRequirementInput) {
  await assertBuyRequirement(input);
  if (!isRazorpayConfigured()) throw new DispatchServiceError("paymentUnavailable");
  const order = await createRazorpayOrder(await rentRequirementFee(), `buyreq_${input.buyerId}_${Date.now()}`);
  if (!order) throw new DispatchServiceError("paymentUnavailable");
  return { order, keyId: process.env.RAZORPAY_KEY_ID ?? null };
}

export async function confirmBuyRequirement(input: BuyRequirementInput, payment: { orderId: string; paymentId: string; signature: string }) {
  const fee = await rentRequirementFee();
  const valid = await verifyPaidOrder({ ...payment, amountRupees: fee, receiptPrefix: `buyreq_${input.buyerId}_` });
  if (!valid) throw new DispatchServiceError("invalidSignature");
  const already = await prisma.dispatchRequest.findFirst({ where: { razorpayOrderId: payment.orderId } });
  if (already) return already;
  return createBuyRequirement(input, { amount: fee, orderId: payment.orderId });
}

/** A partner's Daily Task list: new ones sent to them (no contact), and the ones they accepted (with contact). */
export async function rentTasksFor(agentProfileId: string) {
  const rows = await prisma.dispatchRequest.findMany({
    where: {
      purpose: "RENT",
      requirementDetails: { not: Prisma.DbNull },
      OR: [
        { status: "COMPANY", acceptedByAgentId: null, notifications: { some: { agentId: agentProfileId } } },
        { status: "MATCHED", acceptedByAgentId: agentProfileId },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { buyer: { select: { name: true, phone: true } } },
  });
  return rows.map((r) => {
    const d = asDetails(r.requirementDetails);
    const mine = r.status === "MATCHED";
    return {
      id: r.id,
      createdAt: r.createdAt,
      accepted: mine,
      propertyType: r.propertyType,
      title: `${r.propertyType ? (PROPERTY_TYPE_LABELS[r.propertyType] ?? r.propertyType) : "Any property"} on rent`,
      where: [d.society, d.locality, d.city].filter(Boolean).join(", "),
      rows: [...(d.rows ?? []), ...(d.notes ? [["Other needs", d.notes] as [string, string]] : [])],
      clientName: mine ? d.name || r.buyer.name : null,
      clientPhone: mine ? r.buyer.phone || d.phone || null : null,
    };
  });
}

/** The first partner to accept gets the customer's number and the task closes for everyone else. */
export async function acceptRentTask(taskId: string, agentProfileId: string) {
  const sent = await prisma.dispatchNotification.findUnique({
    where: { dispatchRequestId_agentId: { dispatchRequestId: taskId, agentId: agentProfileId } },
  });
  if (!sent) throw new DispatchServiceError("notNotified");
  const agent = await prisma.agentProfile.findUnique({
    where: { id: agentProfileId },
    select: { status: true, primeStatus: true, agentCode: true, user: { select: { name: true, phone: true } } },
  });
  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) throw new DispatchServiceError("notPrime");

  const claim = await prisma.dispatchRequest.updateMany({
    where: { id: taskId, purpose: "RENT", status: "COMPANY", acceptedByAgentId: null, requirementDetails: { not: Prisma.DbNull } },
    data: { status: "MATCHED", acceptedByAgentId: agentProfileId, acceptedAt: new Date() },
  });
  if (claim.count === 0) throw new DispatchServiceError("alreadyTaken");

  const task = await prisma.dispatchRequest.findUniqueOrThrow({ where: { id: taskId }, include: { buyer: { select: { id: true, name: true, phone: true, email: true } } } });
  await notifyUser(
    task.buyer,
    `A verified partner (${agent.user.name ?? agent.agentCode}${agent.user.phone ? `, ${agent.user.phone}` : ""}) has taken up your Rent requirement and will call you shortly.`,
    "A partner accepted your requirement",
  ).catch(() => {});
  const d = asDetails(task.requirementDetails);
  return { clientName: d.name || task.buyer.name, clientPhone: task.buyer.phone || d.phone || null };
}
