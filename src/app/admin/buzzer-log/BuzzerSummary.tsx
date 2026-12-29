import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { RINGING_MS } from "@/lib/buyerInterest";
import { STAGE_GAP_MS, isHeldForMorning } from "@/lib/listingRequest";
import { DISPATCH_LIVE_MS, EXCLUDED_BATCH } from "@/lib/dispatch";
import { Pill } from "@/components/admin/ui";
import { areaKey, buzzerState, matchesPartner, rungPartners } from "./rung";

const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const STATE = {
  RINGING: { label: "Ringing now", tone: "blue" },
  HELD: { label: "Rings at 7 am", tone: "slate" },
  PICKED: { label: "Picked up", tone: "green" },
  MISSED: { label: "Nobody picked up", tone: "red" },
  CLOSED: { label: "Closed", tone: "slate" },
} as const;

type State = keyof typeof STATE;
type Picker = { acceptedAt: Date | null; code: string; name: string; phone: string | null };
type Item = {
  key: string;
  kind: "Property buzzer" | "Rent Out / Sell" | "Find a partner";
  logId?: string;
  startedAt: Date;
  again: number;
  title: string;
  where: string;
  who: string;
  whoNote: string;
  rungIds: string[];
  state: State;
  picked: Picker[];
};

const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const took = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} sec` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 3_600_000)} hr`);
const ids = (csv: string | null) => (csv ?? "").split(",").filter(Boolean);
const pretty = (v: string | null) => (v ?? "property").replace(/_/g, " ").toLowerCase();

const agentSelect = { id: true, agentCode: true, user: { select: { name: true, phone: true } } } as const;
type Agent = { agentCode: string | null; user: { name: string; phone: string | null } };
const picker = (a: Agent, acceptedAt: Date | null): Picker => ({ acceptedAt, code: a.agentCode ?? a.user.name, name: a.user.name, phone: a.user.phone });

async function loadItems(interest?: string): Promise<Item[]> {
  const now = new Date().getTime();
  const since = new Date(now - WINDOW_MS);
  const [buzzers, owners, finds] = await Promise.all([
    prisma.buyerInterest.findMany({
      where: interest ? { id: interest } : { cycleStartedAt: { gte: since } },
      include: { acceptances: { orderBy: { acceptedAt: "asc" }, select: { acceptedAt: true, agent: { select: agentSelect } } } },
      orderBy: { cycleStartedAt: "desc" },
      take: 200,
    }),
    interest
      ? []
      : prisma.listingRequest.findMany({
          where: { lastBuzzAt: { gte: since } },
          include: { acceptedAgent: { select: agentSelect } },
          orderBy: { lastBuzzAt: "desc" },
          take: 200,
        }),
    interest
      ? []
      : prisma.dispatchRequest.findMany({
          where: { createdAt: { gte: since }, status: { not: "COMPANY" } },
          include: { acceptedAgent: { select: agentSelect }, buyer: { select: { name: true, phone: true } }, notifications: { where: { batch: { not: EXCLUDED_BATCH } }, select: { agentId: true } } },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
  ]);
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(buzzers.map((b) => b.buyerId))] } }, select: { id: true, name: true, phone: true } });
  const requester = new Map(users.map((u) => [u.id, u]));

  // The "society" a customer picks is a locality name; add its city so it groups and filters like the other buzzers.
  const localities = [...new Set(finds.flatMap((f) => (f.societyName ? [f.societyName] : [])))];
  const places = await prisma.masterProperty.findMany({ where: { locality: { in: localities } }, select: { locality: true, city: true }, distinct: ["locality", "city"] });
  const cityOf = new Map<string, string>();
  for (const p of places) {
    const key = areaKey(p.locality ?? "");
    // The same locality name in two cities: show no city rather than a wrong one.
    cityOf.set(key, cityOf.has(key) && areaKey(cityOf.get(key)!) !== areaKey(p.city) ? "" : p.city);
  }

  const items: Item[] = [
    ...buzzers.map((r): Item => ({
      key: r.id,
      kind: "Property buzzer",
      logId: r.id,
      startedAt: r.cycleStartedAt,
      again: r.rebuzzCount,
      title: r.listingTitle,
      where: [r.listingLocality, r.listingCity].filter(Boolean).join(", "),
      who: requester.get(r.buyerId)?.name ?? "—",
      whoNote: [r.requesterRole === "OWNER" ? "Owner" : "Buyer", requester.get(r.buyerId)?.phone].filter(Boolean).join(" · "),
      rungIds: ids(r.notifiedAgentIds),
      state: buzzerState(r.acceptances.length > 0, r.status === "CLOSED", r.cycleStartedAt, RINGING_MS, now),
      picked: r.acceptances.map((a) => picker(a.agent, a.acceptedAt)),
    })),
    ...owners.map((r): Item => ({
      key: r.id,
      kind: "Rent Out / Sell",
      startedAt: r.searchStartedAt ?? r.createdAt,
      again: 0,
      title: `${pretty(r.propertyType)} for ${r.purpose === "SELL" ? "sale" : "rent"}${r.societyName ? ` · ${r.societyName}` : ""}`,
      where: [r.locality, r.city].filter(Boolean).join(", "),
      who: r.ownerName,
      whoNote: `Owner · ${r.ownerPhone}`,
      rungIds: ids(r.alertedAgentIds),
      // Each widening step refreshes lastBuzzAt, so a quiet couple of minutes means the ladder has finished.
      state: isHeldForMorning(r) ? "HELD" : buzzerState(!!r.acceptedAgent, r.status === "CANCELLED", r.lastBuzzAt, 2 * STAGE_GAP_MS, now),
      picked: r.acceptedAgent ? [picker(r.acceptedAgent, r.acceptedAt)] : [],
    })),
    ...finds.map((r): Item => ({
      key: r.id,
      kind: "Find a partner",
      startedAt: r.createdAt,
      again: 0,
      title: `${r.bhk ? `${r.bhk} BHK ` : ""}${pretty(r.propertyType)} · ${r.purpose.toLowerCase()}`,
      where: [r.societyName, cityOf.get(areaKey(r.societyName ?? ""))].filter(Boolean).join(", "),
      who: r.buyer.name,
      whoNote: ["Customer", r.buyer.phone].filter(Boolean).join(" · "),
      rungIds: r.notifications.map((n) => n.agentId),
      state: buzzerState(!!r.acceptedAgent, r.status === "CANCELLED", r.status === "SEARCHING" ? r.batchStartedAt : null, DISPATCH_LIVE_MS, now),
      // No "after X": when the customer changed partner, the restart time is gone once somebody accepts.
      picked: r.acceptedAgent ? [picker(r.acceptedAgent, null)] : [],
    })),
  ];
  return items.map((i) => ({ ...i, where: i.where || "Area not given" })).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

/** One row per buzzer of the last 7 days: where it is ringing, on how many partners, and who picked it up. */
export async function BuzzerSummary({ area, agent, interest }: { area?: string; agent?: string; interest?: string }) {
  const all = await loadItems(interest);
  const inArea = area ? all.filter((i) => i.where.toLowerCase().includes(area.toLowerCase())) : all;

  const agents = await prisma.agentProfile.findMany({
    where: { id: { in: [...new Set(inArea.flatMap((i) => i.rungIds))] } },
    select: { ...agentSelect, status: true, buzzerAlerts: true },
  });
  const byId = new Map(agents.map((a) => [a.id, a]));
  const agentName = new Map(agents.map((a) => [a.id, a.agentCode ?? a.user.name]));
  const items = inArea
    .map((i) => ({ ...i, rungIds: rungPartners(i.kind, i.rungIds, byId) }))
    .filter((i) => !agent || matchesPartner(agent, [...i.rungIds.map((id) => agentName.get(id) ?? ""), ...i.picked.map((p) => p.code)]));

  const areas = new Map<string, { name: string; total: number; ringing: number; picked: number; missed: number }>();
  for (const { where, state } of items) {
    const a = areas.get(areaKey(where)) ?? { name: where.trim(), total: 0, ringing: 0, picked: 0, missed: 0 };
    a.total += 1;
    if (state === "RINGING") a.ringing += 1;
    if (state === "PICKED") a.picked += 1;
    if (state === "MISSED") a.missed += 1;
    areas.set(areaKey(where), a);
  }

  if (items.length === 0) return null;

  const box = "overflow-x-auto rounded-3xl border border-slate-200/80 bg-white shadow-soft";
  const head = "border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400";

  return (
    <>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink">Area-wise (last 7 days, latest 200 of each type)</h2>
        <div className={box}>
          <table className="w-full text-left text-sm">
            <thead className={head}>
              <tr>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Buzzers</th>
                <th className="px-4 py-3">Ringing now</th>
                <th className="px-4 py-3">Picked up</th>
                <th className="px-4 py-3">Nobody picked up</th>
              </tr>
            </thead>
            <tbody>
              {[...areas.values()].sort((a, b) => b.total - a.total).map((a) => (
                <tr key={a.name} className="border-b border-slate-50">
                  <td className="px-4 py-2 font-semibold">{a.name}</td>
                  <td className="px-4 py-2">{a.total}</td>
                  <td className="px-4 py-2">{a.ringing}</td>
                  <td className="px-4 py-2 text-emerald-700">{a.picked}</td>
                  <td className="px-4 py-2 text-rose-600">{a.missed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink">Every buzzer: who was rung, who picked up</h2>
        <div className={box}>
          <table className="w-full text-left text-sm">
            <thead className={head}>
              <tr>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Property / area</th>
                <th className="px-4 py-3">Who is ringing</th>
                <th className="px-4 py-3">Rung on</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Picked up by</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.key} className="border-b border-slate-50 align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500">
                    {when(i.startedAt)}
                    {i.again > 0 && <div className="text-xs">Rung again {i.again}×</div>}
                  </td>
                  <td className="px-4 py-2">
                    {i.logId ? <Link href={`/admin/buzzer-log?interest=${i.logId}`} className="font-semibold hover:underline">{i.title}</Link> : <span className="font-semibold">{i.title}</span>}
                    <div className="text-xs text-slate-500">{i.kind} · {i.where}</div>
                  </td>
                  <td className="px-4 py-2">
                    {i.who}
                    <div className="text-xs text-slate-500">{i.whoNote}</div>
                  </td>
                  <td className="max-w-xs px-4 py-2">
                    <span className="font-semibold">{i.rungIds.length} partner{i.rungIds.length === 1 ? "" : "s"}</span>
                    <div className="text-xs text-slate-500">{i.rungIds.map((id) => agentName.get(id) ?? "—").join(", ")}</div>
                  </td>
                  <td className="px-4 py-2"><Pill tone={STATE[i.state].tone}>{STATE[i.state].label}</Pill></td>
                  <td className="px-4 py-2">
                    {i.picked.length === 0
                      ? "—"
                      : i.picked.map((p) => (
                          <div key={p.code}>
                            <span className="font-semibold">{p.code}</span>
                            <div className="text-xs text-slate-500">
                              {[p.name, p.phone].filter(Boolean).join(" · ")}
                              {p.acceptedAt && <><br />after {took(p.acceptedAt.getTime() - i.startedAt.getTime())}</>}
                            </div>
                          </div>
                        ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
