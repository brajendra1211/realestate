import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, CheckCircle2, Contact, Search, UserCheck, Users } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AdminPage, StatCard, Pill, EmptyState, Notice, btnGhost, btnPrimary, inputCls } from "@/components/admin/ui";
import { VISIT_PURPOSES } from "@/lib/officeVisit";
import { guestWhere, phoneSearch, readVisitFilters, visitDateRanges, visitWhere, type VisitFilters } from "@/lib/officeVisitFilter";
import { logOfficeVisitAction } from "./actions";
import { SmartInput } from "@/components/forms/FormKit";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 30;

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const RELATIONS = [
  ["CLIENT", "Client"],
  ["INVESTOR", "Investor"],
  ["FRIEND", "Friend"],
  ["RELATIVE", "Relative"],
];
const INTERESTS = [
  ["BUY", "Property Buy"],
  ["INVESTMENT", "Investment"],
  ["GENERAL", "General inquiry"],
];
const label = (options: string[][], value: string) => options.find(([v]) => v === value)?.[1] ?? value;

function link(f: VisitFilters, page = 1) {
  const s = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
  if (page > 1) s.set("page", String(page));
  const str = s.toString();
  return `/admin/office-visits${str ? `?${str}` : ""}`;
}

function FilterSelect({ name, title, value, options }: { name: string; title: string; value: string; options: string[][] }) {
  return (
    <label className="block text-xs font-semibold text-slate-500">
      {title}
      <select name={name} defaultValue={value} className={`${inputCls} mt-1`}>
        <option value="">All</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function OfficeVisitsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");
  const sp = await searchParams;
  const { error, saved } = sp;
  const f = readVisitFilters(sp);
  const active = Object.entries(f).some(([k, v]) => v && k !== "sort");

  // What the drop-downs offer: only cities, desk people and staff that have visits. A visit stores the partner's id
  // only, so partner searches go through these ids.
  const [partnerIds, metWithRows, staffRows] = await Promise.all([
    prisma.agentOfficeVisit.groupBy({ by: ["agentId"] }),
    prisma.agentOfficeVisit.groupBy({ by: ["metWith"], where: { metWith: { not: null } }, orderBy: { metWith: "asc" } }),
    prisma.agentOfficeVisit.groupBy({ by: ["markedByName"], where: { markedByName: { not: null } }, orderBy: { markedByName: "asc" } }),
  ]);
  const known = { id: { in: partnerIds.map((p) => p.agentId) } };
  const [cityRows, foundAgents] = await Promise.all([
    prisma.agentProfile.findMany({ where: known, select: { id: true, city: true } }),
    f.q
      ? prisma.agentProfile.findMany({
          where: {
            ...known,
            OR: [
              { agentCode: { contains: f.q } },
              { shopName: { contains: f.q } },
              { user: { OR: [{ name: { contains: f.q } }, { phone: { contains: phoneSearch(f.q) } }] } },
            ],
          },
          select: { id: true },
        })
      : [],
  ]);
  // Partners type their city themselves: "noida" and "Noida " are one city.
  const cityKey = (c: string | null) => c?.trim().toLowerCase() ?? "";
  const cityNames = new Map(cityRows.filter((a) => cityKey(a.city)).map((a) => [cityKey(a.city), a.city!.trim()]));
  const cities = [...cityNames].sort(([a], [b]) => a.localeCompare(b));

  const where = visitWhere(
    f,
    foundAgents.map((a) => a.id),
    cityRows.filter((a) => cityKey(a.city) === cityKey(f.city)).map((a) => a.id),
  );
  const [total, came, people, partners] = await Promise.all([
    prisma.agentOfficeVisit.count({ where }),
    prisma.agentOfficeVisit.count({ where: { AND: [where, { visited: true }] } }),
    prisma.officeVisitor.count({ where: { visit: where, ...guestWhere(f) } }),
    prisma.agentOfficeVisit.groupBy({ by: ["agentId"], where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(sp.page)) || 1));

  const order = f.sort === "old" ? "asc" : "desc";
  const visits = await prisma.agentOfficeVisit.findMany({
    where,
    orderBy: [{ visitedAt: order }, { id: order }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { visitors: true },
  });
  const agents = await prisma.agentProfile.findMany({
    where: { id: { in: visits.map((v) => v.agentId) } },
    select: { id: true, agentCode: true, city: true, user: { select: { name: true, phone: true } } },
  });
  const agentById = new Map(agents.map((a) => [a.id, a]));

  return (
    <AdminPage
      title="Office visits & reception"
      description="Enter the Channel Partner code, mark the office visit, and attach the people who came with the agent. Everything is saved here as a verified database."
    >
      {error && <Notice tone="red">{error}</Notice>}
      {saved && <Notice tone="green">Visit saved.</Notice>}

      <details open={!!error} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
        <summary className="cursor-pointer text-lg font-bold text-ink">+ New visit</summary>
        <form action={logOfficeVisitAction} className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <input name="agentCode" required placeholder="Channel Partner code" className={inputCls} />
            <select name="visited" defaultValue="yes" className={inputCls}>
              <option value="yes">Office visit: Yes</option>
              <option value="no">Office visit: No</option>
            </select>
            <input type="datetime-local" name="visitedAt" className={inputCls} title="Leave empty for now" />
            <input name="notes" placeholder="Notes" className={inputCls} />
            <select name="purpose" defaultValue="" aria-label="Purpose of visit" className={inputCls}>
              <option value="">Purpose of visit</option>
              {Object.entries(VISIT_PURPOSES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input name="propertyRef" maxLength={191} placeholder="Project / sector or listing ID" className={inputCls} />
            <input name="metWith" maxLength={191} placeholder="Assigned RM / desk executive" className={inputCls} />
            <input name="employeeCode" maxLength={191} placeholder="Employee code of that person" className={inputCls} />
          </div>
          <p className="text-sm font-semibold text-slate-600">
            People who came with the agent (optional, up to 5). Date &amp; time is captured automatically.
          </p>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="grid gap-2 md:grid-cols-4">
              <input name={`vName${i}`} placeholder="Full name" className={inputCls} />
              <SmartInput kind="mobile" name={`vMobile${i}`} placeholder="Mobile number" inputMode="numeric" className={inputCls} />
              <select name={`vRelation${i}`} className={inputCls}>
                {RELATIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <select name={`vInterest${i}`} className={inputCls}>
                {INTERESTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <button type="submit" className={btnPrimary}>
            Save visit
          </button>
        </form>
      </details>

      {/* The key redraws the fields when a date chip or "Clear all" changes the filters. */}
      <form key={link(f)} action="/admin/office-visits" className="neon-card space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          {visitDateRanges().map((r) => (
            <Link
              key={r.label}
              href={link({ ...f, from: r.from, to: r.to })}
              className={`neon-chip ${f.from === r.from && f.to === r.to ? "is-cyan" : "is-muted"}`}
            >
              {r.label}
            </Link>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            name="q"
            defaultValue={f.q}
            aria-label="Search visits"
            placeholder="Search partner name, code or phone, visitor name or mobile, property, meeting with, employee code, notes…"
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
          <label className="block text-xs font-semibold text-slate-500">
            From date
            <input type="date" name="from" defaultValue={f.from} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            To date
            <input type="date" name="to" defaultValue={f.to} className={`${inputCls} mt-1`} />
          </label>
          <FilterSelect name="visited" title="Office visit" value={f.visited} options={[["yes", "Visited"], ["no", "Not visited"]]} />
          <FilterSelect name="purpose" title="Purpose" value={f.purpose} options={[...Object.entries(VISIT_PURPOSES), ["NONE", "Not filled"]]} />
          <FilterSelect name="guests" title="Came with people" value={f.guests} options={[["yes", "With people"], ["no", "Partner alone"]]} />
          <FilterSelect name="relation" title="Visitor type" value={f.relation} options={RELATIONS} />
          <FilterSelect name="interest" title="Visitor interest" value={f.interest} options={INTERESTS} />
          <FilterSelect name="city" title="Partner city" value={cityKey(f.city)} options={cities} />
          <FilterSelect name="metWith" title="Meeting with" value={f.metWith} options={metWithRows.map((r) => [r.metWith!, r.metWith!])} />
          <FilterSelect name="staff" title="Saved by" value={f.staff} options={staffRows.map((r) => [r.markedByName!, r.markedByName!])} />
          <label className="block text-xs font-semibold text-slate-500">
            Order
            <select name="sort" defaultValue={f.sort} className={`${inputCls} mt-1`}>
              <option value="">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={btnPrimary}>
            Show results
          </button>
          {active && (
            <Link href="/admin/office-visits" className={btnGhost}>
              Clear all
            </Link>
          )}
        </div>
      </form>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={active ? "Entries found" : "All entries"} value={total} icon={Building2} />
        <StatCard label="Visited the office" value={came} icon={CheckCircle2} tone="green" />
        <StatCard label="People who came along" value={people} icon={Users} tone="violet" />
        <StatCard label="Different partners" value={partners.length} icon={Contact} tone="amber" />
      </div>

      {visits.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title={active ? "No visits match" : "No visits yet"}
          text={active ? "Change or clear the filters above." : "Saved office visits appear here."}
        />
      ) : (
        <div className="space-y-3">
          {visits.map((v) => {
            const a = agentById.get(v.agentId);
            return (
              <div key={v.id} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-ink">
                    {a?.user.name ?? "Agent"} · {a?.agentCode}
                  </p>
                  {a?.user.phone && (
                    <a href={`tel:${a.user.phone}`} className="text-sm text-brand-600">
                      {a.user.phone}
                    </a>
                  )}
                  {a?.city && <span className="text-xs text-slate-500">{a.city}</span>}
                  <Pill tone={v.visited ? "green" : "slate"}>{v.visited ? "Visited" : "Not visited"}</Pill>
                  {v.purpose && <Pill tone="violet">{VISIT_PURPOSES[v.purpose] ?? v.purpose}</Pill>}
                  <span className="text-xs text-slate-400">
                    {dt(v.visitedAt)}
                    {v.markedByName ? ` · by ${v.markedByName}` : ""}
                  </span>
                </div>
                {(v.propertyRef || v.metWith || v.employeeCode) && (
                  <p className="mt-1 text-sm text-slate-600">
                    {[
                      v.propertyRef && `Property: ${v.propertyRef}`,
                      v.metWith && `Meeting with: ${v.metWith}`,
                      v.employeeCode && `Employee code: ${v.employeeCode}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {v.notes && <p className="mt-1 text-sm text-slate-600">{v.notes}</p>}
                {v.visitors.length > 0 && (
                  <ul className="mt-3 divide-y divide-slate-100 text-sm">
                    {v.visitors.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                        <span className="font-semibold text-ink">{p.name}</span>
                        <a href={`tel:${p.mobile}`} className="text-brand-600">
                          {p.mobile}
                        </a>
                        <Pill tone="blue">{label(RELATIONS, p.relation)}</Pill>
                        <Pill tone="amber">{label(INTERESTS, p.interest)}</Pill>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            {total} entries · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link className="neon-chip is-cyan" href={link(f, page - 1)}>
                ← Previous
              </Link>
            )}
            {page < pages && (
              <Link className="neon-chip is-cyan" href={link(f, page + 1)}>
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}
