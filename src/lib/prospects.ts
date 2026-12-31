import type { PartnerProspect, Prisma } from "@/generated/prisma";
import { findNearbyAgents } from "@/lib/agentGeo";
import { prisma } from "@/lib/prisma";
import { tellAdmins } from "@/lib/notifications";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";

// Channel Partner prospect board. A partner adds a name + mobile under one of three columns; it lands in the admin's
// "Partner leads & invites" section, where the team contacts the person by hand and writes the outcome. Nothing is sent
// to these numbers automatically. A person who joins with the same mobile is matched on their own.

export const PROSPECT_KINDS = ["CP_JOINING", "RENT_OUT", "SALE"] as const;
export type ProspectKind = (typeof PROSPECT_KINDS)[number];

export const PROSPECT_KIND_LABEL: Record<ProspectKind, string> = {
  CP_JOINING: "Channel Partner Joining",
  RENT_OUT: "Property Rent Out",
  SALE: "Property Sale",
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
// The admin's section

export const PROSPECT_STATE_LABEL = { NEW: "New", CONTACTED: "Contacted", JOINED: "Joined", CLOSED: "Closed" } as const;
export type ProspectState = keyof typeof PROSPECT_STATE_LABEL;

export const isProspectState = (v: unknown): v is ProspectState => typeof v === "string" && v in PROSPECT_STATE_LABEL;

export const PROSPECT_STATE_WHERE = {
  NEW: { status: "ACTIVE", contactedAt: null },
  CONTACTED: { status: "ACTIVE", contactedAt: { not: null } },
  JOINED: { status: "JOINED" },
  CLOSED: { status: "STOPPED" },
} satisfies Record<ProspectState, Prisma.PartnerProspectWhereInput>;

export function prospectState(p: Pick<PartnerProspect, "status" | "contactedAt">): ProspectState {
  if (p.status === "JOINED") return "JOINED";
  if (p.status === "STOPPED") return "CLOSED";
  return p.contactedAt ? "CONTACTED" : "NEW";
}

/** What the team saved for one person. `state` is null when only the note was changed. */
export async function updateProspectByAdmin(id: string, state: ProspectState | null, note: string) {
  const now = new Date();
  const open = { status: "ACTIVE", joinedAt: null, stoppedAt: null, stopReason: null, joinedUserId: null };
  const change = {
    NEW: { ...open, contactedAt: null },
    CONTACTED: { ...open, contactedAt: now },
    JOINED: { status: "JOINED", joinedAt: now, stoppedAt: null, stopReason: "MANUAL" },
    CLOSED: { ...open, status: "STOPPED", stoppedAt: now, stopReason: "MANUAL" },
  };
  await prisma.partnerProspect.updateMany({
    where: { id },
    data: { adminNote: note.trim().slice(0, 1000) || null, ...(state ? change[state] : {}) },
  });
}

/** The text the team's WhatsApp opens with; a person reads it and presses send. */
export function inviteText(p: { kind: string; name: string; agentCode: string | null; partner: string }, siteName: string) {
  if (p.kind === "CP_JOINING") {
    return `Namaste ${p.name}, ${p.partner} ne aapko ${siteName} Channel Partner banne ke liye invite kiya hai. Judne ke liye: ${joinLink(p.agentCode)}`;
  }
  return `Namaste ${p.name}, ${p.partner} ne bataya ki aap apni property ${p.kind === "SALE" ? "bechna" : "rent par dena"} chahte hain. ${siteName} par yahan daaliye: ${siteBase()}/list-property`;
}

/** The registration page, with the partner's code as the referral when there is one. */
export const joinLink = (agentCode: string | null) => `${siteBase()}/register/agent${agentCode ? `?ref=${encodeURIComponent(agentCode)}` : ""}`;

/** The paid-up partners nearest to a place, for a person who called the office to join. */
export async function partnersNear(point: { latitude: number; longitude: number }) {
  const near = await findNearbyAgents(point.latitude, point.longitude, 100, 20);
  const partners = await prisma.agentProfile.findMany({
    where: { id: { in: near.map((n) => n.agentProfileId) }, agentCode: { not: null }, status: "APPROVED" },
    select: { id: true, agentCode: true, shopName: true, shopAddress: true, city: true, user: { select: { name: true, phone: true } } },
  });
  return near.flatMap((n) => {
    const p = partners.find((x) => x.id === n.agentProfileId);
    if (!p) return [];
    return [{ id: p.id, name: p.user.name ?? "Partner", phone: p.user.phone, code: p.agentCode, shop: p.shopName, address: p.shopAddress ?? p.city, joinLink: joinLink(p.agentCode), distanceKm: Math.round(n.distanceKm * 10) / 10 }];
  });
}
export type NearPartner = Awaited<ReturnType<typeof partnersNear>>[number];

function siteBase() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || process.env.AUTH_URL || "https://pronesto.in").replace(/\/$/, "");
}

// ---------------------------------------------------------------------------------------------------------------
// Partner actions

/** `calledFrom`: the person called the office from there, and the admin gives them to this partner. */
export async function addProspect(agentId: string, input: { kind: unknown; name: unknown; phone: unknown }, calledFrom?: string) {
  if (!isProspectKind(input.kind)) throw new ProspectError("Choose a column.");
  const kind = input.kind;
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 2) throw new ProspectError("Enter the person's name.");
  const phone = normalizeProspectPhone(String(input.phone ?? ""));
  if (!phone) throw new ProspectError("Enter a valid 10-digit Indian mobile number.");

  const agent = await prisma.agentProfile.findUnique({
    where: { id: agentId },
    select: { agentCode: true, user: { select: { name: true, phone: true } } },
  });
  if (!agent) throw new ProspectError("Partner profile not found.");
  if (!calledFrom && agent.user.phone && last10(agent.user.phone) === last10(phone)) throw new ProspectError("This is your own number.");

  if (kind === "CP_JOINING") {
    const already = await prisma.agentProfile.findFirst({
      where: { agentCode: { not: null }, user: { phone: { endsWith: last10(phone) } } },
      select: { id: true },
    });
    if (already) throw new ProspectError("This number already belongs to a Channel Partner.");
  }

  const dup = await prisma.partnerProspect.findFirst({ where: { kind, phone, OR: [{ agentId }, { status: "ACTIVE" }] }, include: { agent: { select: { agentCode: true, user: { select: { name: true } } } } } });
  if (dup && calledFrom) {
    const holder = `${dup.agent.user.name} (${dup.agent.agentCode ?? "no code yet"})`;
    throw new ProspectError(
      dup.status === "ACTIVE"
        ? `${holder} already has this number. To give it to another partner, first set it to Closed in All leads.`
        : `${holder} had this number before. Open it again in All leads, or choose another partner.`,
    );
  }
  if (dup) {
    throw new ProspectError(dup.agentId === agentId ? "You have already added this number here." : "Another partner is already following up this number.");
  }

  const added = await prisma.partnerProspect.create({ data: { agentId, kind, name, phone, calledFrom } });
  if (calledFrom) {
    await alertPartner(agentId, "New partner for you", `${name} (${phone}) ne ${calledFrom} se Channel Partner banne ke liye office mein call kiya hai. Inse baat karein aur apne link se register karwayein: ${joinLink(agent.agentCode)}`);
    return added;
  }
  await tellAdmins("New partner lead", `${agent.user.name} (${agent.agentCode ?? "no code yet"}) added ${name}, ${phone}, for ${PROSPECT_KIND_LABEL[kind]}.`, "/admin/prospects");
  return added;
}

async function closeProspects(ids: string[], reason: "AUTO_MATCH" | "MANUAL", joinedUserId?: string | null) {
  if (ids.length === 0) return;
  await prisma.partnerProspect.updateMany({
    where: { id: { in: ids }, status: { not: "JOINED" } },
    data: { status: "JOINED", stopReason: reason, joinedAt: new Date(), joinedUserId: joinedUserId ?? undefined },
  });
}

/** "Mark joined": for when the person joined from another number. */
export async function markProspectJoined(agentId: string, prospectId: string) {
  const p = await prisma.partnerProspect.findUnique({ where: { id: prospectId } });
  if (!p || p.agentId !== agentId) throw new ProspectError("Not found.");
  if (p.status === "JOINED") return p;
  await closeProspects([p.id], "MANUAL");
  return prisma.partnerProspect.findUnique({ where: { id: p.id } });
}

export async function listProspects(agentId: string) {
  return prisma.partnerProspect.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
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
 * (the admin's share of the first plan payment) is credited to them by activateAgentPrime.
 */
export async function linkProspectReferrer(newAgentId: string) {
  const a = await prisma.agentProfile.findUnique({
    where: { id: newAgentId },
    select: { id: true, agentCode: true, referringAgentId: true, user: { select: { phone: true } } },
  });
  if (!a || a.agentCode || a.referringAgentId || !a.user.phone) return null;
  const phone = normalizeProspectPhone(a.user.phone);
  if (!phone) return null;
  const rows = await prisma.partnerProspect.findMany({
    where: { kind: "CP_JOINING", phone, agentId: { not: newAgentId } },
    orderBy: { createdAt: "asc" },
  });
  // The team closing an entry does not cost the partner the commission, unless another partner has added the number since.
  const first = rows.find((r) => r.status !== "STOPPED") ?? rows[0];
  if (!first) return null;
  await prisma.agentProfile.update({ where: { id: newAgentId }, data: { referringAgentId: first.agentId } });
  return first.agentId;
}

/**
 * After a new partner has paid the joining fee (payment confirmed in the app/website, or Razorpay's webhook):
 * every board entry with that mobile turns Joined, and the partners who added it are alerted. Safe to call more than once.
 */
export async function markPartnerJoinedByPayment(newAgentId: string, commission?: number) {
  const a = await prisma.agentProfile.findUnique({
    where: { id: newAgentId },
    select: { userId: true, referringAgentId: true, user: { select: { name: true, phone: true } } },
  });
  const phone = normalizeProspectPhone(a?.user.phone);
  if (!a || !phone) return 0;
  const rows = await prisma.partnerProspect.findMany({ where: { kind: "CP_JOINING", phone, status: { not: "JOINED" } } });
  if (rows.length === 0) return 0;
  await closeProspects(rows.map((r) => r.id), "AUTO_MATCH", a.userId);
  for (const r of rows) {
    const isReferrer = r.agentId === a.referringAgentId;
    const money = isReferrer && commission ? ` Aapka ₹${commission.toLocaleString("en-IN")} referral commission credit hoga.` : "";
    void alertPartner(r.agentId, "Prospect joined", `${r.name} (${phone}) ne joining payment karke Channel Partner join kar liya.${money}`);
  }
  return rows.length;
}

/** An owner posted a Rent Out / Sell request: the matching board entries turn Joined. */
export async function markOwnerProspectJoined(rawPhone: string | null | undefined, purpose: string, userId?: string | null) {
  const phone = normalizeProspectPhone(rawPhone);
  if (!phone) return 0;
  const kind: ProspectKind = purpose === "SELL" ? "SALE" : "RENT_OUT";
  const rows = await prisma.partnerProspect.findMany({ where: { kind, phone, status: { not: "JOINED" } } });
  if (rows.length === 0) return 0;
  await closeProspects(rows.map((r) => r.id), "AUTO_MATCH", userId ?? null);
  for (const r of rows) {
    void alertPartner(r.agentId, "Owner posted property", `${r.name} (${phone}) ne ${kind === "SALE" ? "Sell" : "Rent Out"} ke liye property request daal di.`);
  }
  return rows.length;
}
