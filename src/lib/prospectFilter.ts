import type { Prisma } from "@/generated/prisma";
import { DAY_MS, dayStart } from "@/lib/officeVisitFilter";
import { isProspectKind, isProspectState, PROSPECT_STATE_WHERE, type ProspectKind, type ProspectState } from "@/lib/prospects";

export type ProspectFilters = { kind: ProspectKind | null; state: ProspectState | null; q: string; from: string; to: string };

/** The filters in the address bar of the admin's "Partner leads & invites", for the page and its Excel file. */
export function readProspectFilters(p: Record<string, string | undefined>): ProspectFilters {
  const day = (v = "") => (dayStart(v) ? v : "");
  return {
    kind: isProspectKind(p.kind) ? p.kind : null,
    state: isProspectState(p.s) ? p.s : null,
    q: (p.q ?? "").trim().slice(0, 80),
    from: day(p.from),
    to: day(p.to),
  };
}

/** Added from the start of `from` to the end of `to`, in India time. */
export function addedBetween(f: Pick<ProspectFilters, "from" | "to">): Prisma.PartnerProspectWhereInput {
  const from = dayStart(f.from);
  const to = dayStart(f.to);
  return from || to ? { createdAt: { ...(from && { gte: from }), ...(to && { lt: new Date(to.getTime() + DAY_MS) }) } } : {};
}

export function prospectWhere(f: ProspectFilters): Prisma.PartnerProspectWhereInput {
  const digits = f.q.replace(/\D/g, "");
  return {
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.state ? PROSPECT_STATE_WHERE[f.state] : {}),
    ...addedBetween(f),
    ...(f.q
      ? { OR: [{ name: { contains: f.q } }, ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-10) } }] : []), { agent: { OR: [{ agentCode: { contains: f.q } }, { user: { name: { contains: f.q } } }] } }] }
      : {}),
  };
}
