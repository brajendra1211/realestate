import type { Prisma } from "@/generated/prisma";
import { cleanMobile, VISIT_PURPOSES, VISITOR_INTERESTS, VISITOR_RELATIONS } from "@/lib/officeVisit";
import { dayKey } from "@/lib/salesStats";

type Params = Record<string, string | string[] | undefined>;

const KEYS = ["q", "from", "to", "visited", "purpose", "relation", "interest", "guests", "city", "metWith", "staff", "sort"] as const;
export type VisitFilters = Record<(typeof KEYS)[number], string>;

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in India at the start of a yyyy-mm-dd day, or null when it is not a date. */
export function dayStart(day: string) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00+05:30`) : null;
  return d && !isNaN(d.getTime()) ? d : null;
}

/** The filters in the address bar. Anything that is not a real choice is dropped. */
export function readVisitFilters(sp: Params): VisitFilters {
  const f = Object.fromEntries(KEYS.map((k) => [k, String([sp[k] ?? ""].flat()[0] ?? "").trim()])) as VisitFilters;
  const only = (k: keyof VisitFilters, allowed: readonly string[]) => {
    if (!allowed.includes(f[k])) f[k] = "";
  };
  only("visited", ["yes", "no"]);
  only("purpose", [...Object.keys(VISIT_PURPOSES), "NONE"]);
  only("relation", VISITOR_RELATIONS);
  only("interest", VISITOR_INTERESTS);
  only("guests", ["yes", "no"]);
  only("sort", ["old"]);
  if (!dayStart(f.from)) f.from = "";
  if (!dayStart(f.to)) f.to = "";
  return f;
}

/** The search text as a phone number: "+91 98765 43210" is stored as 9876543210. */
export const phoneSearch = (q: string) => (/^[\d\s()+-]+$/.test(q) ? cleanMobile(q) || q : q);

/** `agentIds` are the partners that match the search text; `cityAgentIds` those of the chosen city. */
export function visitWhere(f: VisitFilters, agentIds: string[], cityAgentIds: string[]): Prisma.AgentOfficeVisitWhereInput {
  const and: Prisma.AgentOfficeVisitWhereInput[] = [];
  if (f.q) {
    const has = { contains: f.q };
    and.push({
      OR: [
        { agentId: { in: agentIds } },
        { propertyRef: has },
        { metWith: has },
        { employeeCode: has },
        { notes: has },
        { markedByName: has },
        { visitors: { some: { OR: [{ name: has }, { mobile: { contains: phoneSearch(f.q) } }] } } },
      ],
    });
  }
  const from = dayStart(f.from);
  const to = dayStart(f.to);
  if (from) and.push({ visitedAt: { gte: from } });
  if (to) and.push({ visitedAt: { lt: new Date(to.getTime() + DAY_MS) } });
  if (f.visited) and.push({ visited: f.visited === "yes" });
  if (f.purpose) and.push({ purpose: f.purpose === "NONE" ? null : f.purpose });
  if (f.guests) and.push({ visitors: f.guests === "yes" ? { some: {} } : { none: {} } });
  const guest = guestWhere(f);
  if (guest) and.push({ visitors: { some: guest } });
  if (f.city) and.push({ agentId: { in: cityAgentIds } });
  if (f.metWith) and.push({ metWith: f.metWith });
  if (f.staff) and.push({ markedByName: f.staff });
  return { AND: and };
}

/** Relation and interest must fit the same person, not two people of one visit. */
export function guestWhere(f: VisitFilters) {
  if (!f.relation && !f.interest) return null;
  return { ...(f.relation && { relation: f.relation }), ...(f.interest && { interest: f.interest }) };
}

/** Ready-made date ranges, as days in India. */
export function visitDateRanges(now = Date.now()) {
  const day = (ago: number) => dayKey(new Date(now - ago * DAY_MS));
  const today = day(0);
  const month = today.slice(0, 7);
  const lastMonthEnd = new Date(Date.parse(`${month}-01T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
  return [
    { label: "Any date", from: "", to: "" },
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: day(1), to: day(1) },
    { label: "Last 7 days", from: day(6), to: today },
    { label: "This month", from: `${month}-01`, to: today },
    { label: "Last month", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
  ];
}
