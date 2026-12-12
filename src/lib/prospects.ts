import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { isWhatsAppConfigured, sendWhatsAppTemplate, sendWhatsAppText } from "@/lib/whatsapp";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";

// Channel Partner prospect board. A partner adds a name + mobile under one of three columns; the company then
// messages that number on the admin's schedule until the person joins (auto-matched by mobile number) or the
// partner presses "Mark Joined / Stop Shoot".

export const PROSPECT_KINDS = ["CP_JOINING", "RENT_OUT", "SALE"] as const;
export type ProspectKind = (typeof PROSPECT_KINDS)[number];

export const PROSPECT_KIND_LABEL: Record<ProspectKind, string> = {
  CP_JOINING: "Channel Partner Joining",
  RENT_OUT: "Property Rent Out",
  SALE: "Property Sale",
};

export const PROSPECT_KIND_HINT: Record<ProspectKind, string> = {
  CP_JOINING: "People who could join as Channel Partners. They get joining reminders until they pay the joining fee.",
  RENT_OUT: "Owners who want to rent out a property. They get reminders until they post their property.",
  SALE: "Owners who want to sell a property. They get reminders until they post their property.",
};

export function isProspectKind(v: unknown): v is ProspectKind {
  return typeof v === "string" && (PROSPECT_KINDS as readonly string[]).includes(v);
}

export class ProspectError extends Error {}

/** Any Indian mobile written any way (98765 43210, 098765..., +91-98765...) -> "+919876543210", or null. */
export function normalizeProspectPhone(raw: string | null | undefined): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return `+91${d}`;
}

/** The last 10 digits, for matching against phones saved in other formats elsewhere in the app. */
const last10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

// ---------------------------------------------------------------------------------------------------------------
// Admin schedule

const DEFAULT_STEPS: Record<ProspectKind, { dayOffset: number; sendTime: string; message: string }[]> = {
  CP_JOINING: [
    { dayOffset: 0, sendTime: "10:00", message: "Namaste {name}, {partner} ne aapko {site} Channel Partner banne ke liye invite kiya hai. ₹1,000 joining ke saath aaj hi judiye: {link}" },
    { dayOffset: 2, sendTime: "11:00", message: "{name} ji, {site} Channel Partner banke apne area ki property leads aur commission paayein. Join karein: {link}" },
    { dayOffset: 5, sendTime: "11:00", message: "Reminder: {name} ji, aapka {site} Channel Partner invite abhi bhi khula hai. Sawal ho to {partner} ko {partnerPhone} par call karein. {link}" },
    { dayOffset: 10, sendTime: "11:00", message: "Last reminder {name} ji: {site} Channel Partner joining ₹1,000. {link}" },
  ],
  RENT_OUT: [
    { dayOffset: 0, sendTime: "10:00", message: "Namaste {name}, apni property {site} par rent par dijiye. Verified partner {partner} ({partnerPhone}) aapki madad karenge: {link}" },
    { dayOffset: 3, sendTime: "11:00", message: "{name} ji, aapki property ke liye kirayedaar dhoondhna ab aasaan hai. {site} par list karein: {link}" },
    { dayOffset: 7, sendTime: "11:00", message: "Reminder: {name} ji, property rent out karne ke liye {partner} ko {partnerPhone} par call karein. {link}" },
  ],
  SALE: [
    { dayOffset: 0, sendTime: "10:00", message: "Namaste {name}, apni property {site} par bechiye. Verified partner {partner} ({partnerPhone}) aapki madad karenge: {link}" },
    { dayOffset: 3, sendTime: "11:00", message: "{name} ji, sahi buyer aur sahi daam ke liye apni property {site} par list karein: {link}" },
    { dayOffset: 7, sendTime: "11:00", message: "Reminder: {name} ji, property bechne ke liye {partner} ko {partnerPhone} par call karein. {link}" },
  ],
};

/** Puts the starter schedule in for any column the admin has never set up. */
export async function ensureDefaultProspectSchedule() {
  const existing = await prisma.prospectScheduleStep.groupBy({ by: ["kind"], _count: true });
  const have = new Set(existing.map((e) => e.kind));
  const missing = PROSPECT_KINDS.filter((k) => !have.has(k));
  if (missing.length === 0) return;
  await prisma.prospectScheduleStep.createMany({
    data: missing.flatMap((kind) => DEFAULT_STEPS[kind].map((s) => ({ kind, ...s }))),
  });
}

export async function getProspectSchedule() {
  await ensureDefaultProspectSchedule();
  return prisma.prospectScheduleStep.findMany({ orderBy: [{ kind: "asc" }, { dayOffset: "asc" }, { sendTime: "asc" }] });
}

export function validSendTime(t: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** dayOffset days after `from` (counted in India dates), at HH:MM India time. Never in the past. */
export function scheduledSendAt(from: Date, dayOffset: number, sendTime: string, now = new Date()) {
  const ist = new Date(from.getTime() + IST_OFFSET_MS);
  const [h, m] = (validSendTime(sendTime) ? sendTime : "10:00").split(":").map(Number);
  const at = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + dayOffset, h, m) - IST_OFFSET_MS;
  return new Date(Math.max(at, now.getTime()));
}

function siteBase() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || process.env.AUTH_URL || "https://pronesto.in").replace(/\/$/, "");
}

function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? vars[key] : whole));
}

// ---------------------------------------------------------------------------------------------------------------
// Partner actions

export async function addProspect(agentId: string, input: { kind: unknown; name: unknown; phone: unknown }) {
  if (!isProspectKind(input.kind)) throw new ProspectError("Choose a column.");
  const kind = input.kind;
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 2) throw new ProspectError("Enter the person's name.");
  const phone = normalizeProspectPhone(String(input.phone ?? ""));
  if (!phone) throw new ProspectError("Enter a valid 10-digit Indian mobile number.");

  const agent = await prisma.agentProfile.findUnique({
    where: { id: agentId },
    select: { id: true, agentCode: true, status: true, user: { select: { name: true, phone: true } } },
  });
  if (!agent) throw new ProspectError("Partner profile not found.");
  if (agent.user.phone && last10(agent.user.phone) === last10(phone)) throw new ProspectError("This is your own number.");

  if (kind === "CP_JOINING") {
    const already = await prisma.agentProfile.findFirst({
      where: { agentCode: { not: null }, user: { phone: { endsWith: last10(phone) } } },
      select: { id: true },
    });
    if (already) throw new ProspectError("This number already belongs to a Channel Partner.");
  }

  const dup = await prisma.partnerProspect.findFirst({ where: { kind, phone, OR: [{ agentId }, { status: "ACTIVE" }] } });
  if (dup) {
    throw new ProspectError(dup.agentId === agentId ? "You have already added this number here." : "Another partner is already following up this number.");
  }

  const steps = (await getProspectSchedule()).filter((s) => s.kind === kind && s.active);
  const settings = await getSiteSettings();
  const vars = {
    name,
    partner: agent.user.name ?? "your partner",
    partnerPhone: agent.user.phone ?? "",
    code: agent.agentCode ?? "",
    site: settings.siteName,
    link:
      kind === "CP_JOINING"
        ? `${siteBase()}/register/agent${agent.agentCode ? `?ref=${encodeURIComponent(agent.agentCode)}` : ""}`
        : `${siteBase()}/list-property`,
  };
  const now = new Date();
  return prisma.partnerProspect.create({
    data: {
      agentId,
      kind,
      name,
      phone,
      messages: {
        create: steps.map((s, i) => ({
          step: i + 1,
          sendAt: scheduledSendAt(now, s.dayOffset, s.sendTime, now),
          body: fill(s.message, vars),
          templateName: s.templateName || null,
        })),
      },
    },
  });
}

async function closeProspects(ids: string[], status: "JOINED" | "STOPPED", reason: "AUTO_MATCH" | "MANUAL", joinedUserId?: string | null) {
  if (ids.length === 0) return;
  const now = new Date();
  await prisma.$transaction([
    prisma.partnerProspect.updateMany({
      where: { id: { in: ids }, status: "ACTIVE" },
      data: { status, stopReason: reason, ...(status === "JOINED" ? { joinedAt: now } : { stoppedAt: now }), joinedUserId: joinedUserId ?? undefined },
    }),
    prisma.prospectMessage.updateMany({
      where: { prospectId: { in: ids }, status: "PENDING" },
      data: { status: reason === "AUTO_MATCH" ? "AUTO_STOPPED" : "STOPPED" },
    }),
  ]);
}

/** "Mark Joined / Stop Shoot": for when the person joined from another number, or should not be messaged any more. */
export async function markProspectJoined(agentId: string, prospectId: string) {
  const p = await prisma.partnerProspect.findUnique({ where: { id: prospectId } });
  if (!p || p.agentId !== agentId) throw new ProspectError("Not found.");
  if (p.status !== "ACTIVE") return p;
  await closeProspects([p.id], "JOINED", "MANUAL");
  return prisma.partnerProspect.findUnique({ where: { id: p.id } });
}

export async function listProspects(agentId: string) {
  return prisma.partnerProspect.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { messages: { select: { status: true, sendAt: true, sentAt: true }, orderBy: { step: "asc" } } },
  });
}

/** Counts and the next message time, the way the partner screens show each row. */
export function prospectSummary(p: { messages: { status: string; sendAt: Date }[] }) {
  const sent = p.messages.filter((m) => m.status === "SENT").length;
  const next = p.messages.filter((m) => m.status === "PENDING").sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime())[0];
  return { sent, total: p.messages.length, nextAt: next?.sendAt ?? null };
}

// ---------------------------------------------------------------------------------------------------------------
// Automatic matching

async function alertPartner(agentId: string, title: string, body: string) {
  const a = await prisma.agentProfile.findUnique({ where: { id: agentId }, select: { user: { select: { id: true, phone: true, email: true } } } });
  if (!a) return;
  await Promise.allSettled([
    sendPushToUser(a.user.id, { title, body }, { type: "prospect" }),
    notifyUser(a.user, body, title),
  ]);
}

/**
 * Before a new partner's first plan is activated: if a partner had this mobile on their joining board and the new
 * partner came without a referral code, that partner becomes the referrer, so the normal referral commission
 * (50% of the ₹1,000 joining fee = ₹500) is credited to them by activateAgentPrime.
 */
export async function linkProspectReferrer(newAgentId: string) {
  const a = await prisma.agentProfile.findUnique({
    where: { id: newAgentId },
    select: { id: true, agentCode: true, referringAgentId: true, user: { select: { phone: true } } },
  });
  if (!a || a.agentCode || a.referringAgentId || !a.user.phone) return null;
  const phone = normalizeProspectPhone(a.user.phone);
  if (!phone) return null;
  const first = await prisma.partnerProspect.findFirst({
    // ACTIVE, or already turned Joined by the payment webhook arriving before the checkout confirmation.
    where: { kind: "CP_JOINING", phone, status: { in: ["ACTIVE", "JOINED"] }, agentId: { not: newAgentId } },
    orderBy: { createdAt: "asc" },
  });
  if (!first) return null;
  await prisma.agentProfile.update({ where: { id: newAgentId }, data: { referringAgentId: first.agentId } });
  return first.agentId;
}

/**
 * After a new partner has paid the joining fee (payment confirmed in the app/website, or Razorpay's webhook):
 * every board entry with that mobile turns Joined, its pending reminders are auto-stopped, and the partners who
 * added it are alerted. Safe to call more than once.
 */
export async function markPartnerJoinedByPayment(newAgentId: string, commission?: number) {
  const a = await prisma.agentProfile.findUnique({
    where: { id: newAgentId },
    select: { userId: true, referringAgentId: true, user: { select: { name: true, phone: true } } },
  });
  const phone = normalizeProspectPhone(a?.user.phone);
  if (!a || !phone) return 0;
  const rows = await prisma.partnerProspect.findMany({ where: { kind: "CP_JOINING", phone, status: "ACTIVE" } });
  if (rows.length === 0) return 0;
  await closeProspects(rows.map((r) => r.id), "JOINED", "AUTO_MATCH", a.userId);
  for (const r of rows) {
    const isReferrer = r.agentId === a.referringAgentId;
    const money = isReferrer && commission ? ` Aapka ₹${commission.toLocaleString("en-IN")} referral commission credit hoga.` : "";
    void alertPartner(r.agentId, "Prospect joined", `${r.name} (${phone}) ne joining payment karke Channel Partner join kar liya. Unke reminders band ho gaye.${money}`);
  }
  return rows.length;
}

/** An owner posted a Rent Out / Sell request: the matching board entries turn Joined and their reminders stop. */
export async function markOwnerProspectJoined(rawPhone: string | null | undefined, purpose: string, userId?: string | null) {
  const phone = normalizeProspectPhone(rawPhone);
  if (!phone) return 0;
  const kind: ProspectKind = purpose === "SELL" ? "SALE" : "RENT_OUT";
  const rows = await prisma.partnerProspect.findMany({ where: { kind, phone, status: "ACTIVE" } });
  if (rows.length === 0) return 0;
  await closeProspects(rows.map((r) => r.id), "JOINED", "AUTO_MATCH", userId ?? null);
  for (const r of rows) {
    void alertPartner(r.agentId, "Owner posted property", `${r.name} (${phone}) ne ${kind === "SALE" ? "Sell" : "Rent Out"} ke liye property request daal di. Unke reminders band ho gaye.`);
  }
  return rows.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Sender (run every minute from /api/cron/listing-requests and the server's own timer)

let sending = false;

export async function sendDueProspectMessages(limit = 40) {
  if (sending) return 0;
  sending = true;
  try {
    const due = await prisma.prospectMessage.findMany({
      where: { status: "PENDING", sendAt: { lte: new Date() }, prospect: { status: "ACTIVE" } },
      orderBy: { sendAt: "asc" },
      take: limit,
      include: { prospect: { select: { name: true, phone: true, agent: { select: { user: { select: { name: true } } } } } } },
    });
    if (due.length === 0) return 0;
    if (!isWhatsAppConfigured()) {
      await prisma.prospectMessage.updateMany({
        where: { id: { in: due.map((m) => m.id) } },
        data: { status: "FAILED", error: "WhatsApp is not configured on the server." },
      });
      return 0;
    }
    let sent = 0;
    for (const m of due) {
      // Claim it first, so a second server process (or the cron route) never sends the same message twice.
      const claimed = await prisma.prospectMessage.updateMany({ where: { id: m.id, status: "PENDING" }, data: { status: "SENDING" } });
      if (claimed.count === 0) continue;
      const ok = m.templateName
        ? await sendWhatsAppTemplate(m.prospect.phone, m.templateName, [m.prospect.name, m.prospect.agent.user.name ?? ""])
        : await sendWhatsAppText(m.prospect.phone, m.body);
      await prisma.prospectMessage.update({
        where: { id: m.id },
        data: ok ? { status: "SENT", sentAt: new Date(), error: null } : { status: "FAILED", error: "WhatsApp did not accept the message." },
      });
      if (ok) sent++;
    }
    return sent;
  } finally {
    sending = false;
  }
}
