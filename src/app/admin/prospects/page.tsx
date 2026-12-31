import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, CircleSlash, Download, MessageCircle, PhoneCall, PhoneOutgoing, UserPlus } from "lucide-react";
import { auth } from "@/auth";
import type { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AdminPage, EmptyState, Pill, StatCard, btnGhost, btnPrimary, btnSuccess, inputCls } from "@/components/admin/ui";
import {
  inviteText,
  isProspectKind,
  prospectState,
  PROSPECT_KINDS,
  PROSPECT_KIND_LABEL,
  PROSPECT_STATE_LABEL,
  PROSPECT_STATE_WHERE,
  type ProspectState,
} from "@/lib/prospects";
import { addedBetween, prospectWhere, readProspectFilters } from "@/lib/prospectFilter";
import { getSiteSettings } from "@/lib/site-settings";
import { updateProspectAction } from "./actions";

const SHOWN = 200;
const STATES = Object.keys(PROSPECT_STATE_LABEL) as ProspectState[];
const CARD = {
  NEW: { icon: UserPlus, tone: "amber", hint: "Contact these first" },
  CONTACTED: { icon: PhoneOutgoing, tone: "brand", hint: "Waiting for them to join" },
  JOINED: { icon: CheckCircle2, tone: "green", hint: "Joined or posted a property" },
  CLOSED: { icon: CircleSlash, tone: "rose", hint: "Not interested or wrong number" },
} as const;
const PILL = { NEW: "amber", CONTACTED: "blue", JOINED: "green", CLOSED: "slate" } as const;

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

type SearchParams = Promise<{ kind?: string; s?: string; q?: string; from?: string; to?: string }>;

export default async function AdminProspectsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");
  const params = await searchParams;
  const f = readProspectFilters(params);
  const { kind, state, q, from, to } = f;

  const added = addedBetween(f);
  const inKind: Prisma.PartnerProspectWhereInput = { ...added, ...(kind ? { kind } : {}) };
  const where = prospectWhere(f);
  const [rows, found, stateCounts, kindCounts, settings] = await Promise.all([
    prisma.partnerProspect.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: SHOWN,
      include: { agent: { select: { userId: true, agentCode: true, user: { select: { name: true, phone: true } } } } },
    }),
    prisma.partnerProspect.count({ where }),
    Promise.all(STATES.map((s) => prisma.partnerProspect.count({ where: { ...inKind, ...PROSPECT_STATE_WHERE[s] } }))),
    prisma.partnerProspect.groupBy({ by: ["kind"], where: added, _count: true }),
    getSiteSettings(),
  ]);

  const link = (next: { kind?: string | null; s?: string | null; q?: null; from?: null; to?: null }) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ kind, s: state, q, from, to, ...next })) if (v) p.set(k, v);
    return `/admin/prospects${p.size ? `?${p}` : ""}`;
  };
  const kindCount = (k: string | null) => kindCounts.filter((c) => !k || c.kind === k).reduce((n, c) => n + c._count, 0);

  return (
    <AdminPage
      title="Partner leads & invites"
      description="Every name and number a partner adds under Leads & invites comes here. Nothing is sent to them automatically: call or message them yourself, then save the status."
      actions={
        <Link href="/admin/prospects/new" className={btnPrimary}>
          <UserPlus className="h-4 w-4" /> New partner called
        </Link>
      }
    >
      <AutoRefresh seconds={20} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STATES.map((s, i) => (
          <Link key={s} href={link({ s: state === s ? null : s })} className={`rounded-2xl transition ${state === s ? "ring-2 ring-brand-600" : "hover:-translate-y-0.5"}`}>
            <StatCard label={PROSPECT_STATE_LABEL[s]} value={stateCounts[i]} hint={CARD[s].hint} icon={CARD[s].icon} tone={CARD[s].tone} />
          </Link>
        ))}
      </div>

      {/* The key refills the boxes when a filter is cleared by a link. */}
      <form key={`${kind}|${q}|${from}|${to}`} className="flex flex-wrap items-end gap-3">
        {state && <input type="hidden" name="s" value={state} />}
        <label className="block text-xs font-semibold text-slate-500">
          Lead for
          <select name="kind" defaultValue={kind ?? ""} className={`${inputCls} mt-1 !block sm:!w-64`}>
            <option value="">All ({kindCount(null)})</option>
            {PROSPECT_KINDS.map((k) => (
              <option key={k} value={k}>
                {PROSPECT_KIND_LABEL[k]} ({kindCount(k)})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-500">
          From date
          <input type="date" name="from" defaultValue={from} className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-xs font-semibold text-slate-500">
          To date
          <input type="date" name="to" defaultValue={to} className={`${inputCls} mt-1`} />
        </label>
        <input name="q" type="search" defaultValue={q} aria-label="Search" placeholder="Name, number or partner" className={`${inputCls} sm:!w-64`} />
        <button className={btnGhost}>Apply</button>
        {(kind || q || from || to) && (
          <Link href={link({ kind: null, q: null, from: null, to: null })} className={btnGhost}>
            Clear
          </Link>
        )}
        {/* Sends the boxes as they are, so nobody has to press Apply first. */}
        <button formAction="/admin/prospects/export" className={btnSuccess}>
          <Download className="h-4 w-4" /> Download Excel
        </button>
      </form>

      {found > SHOWN && <p className="text-sm text-slate-500">Showing the newest {SHOWN} of {found}. Search or filter to find older ones.</p>}

      {rows.length === 0 ? (
        <EmptyState icon={UserPlus} title="Nobody here" text={found || q || state || kind || from || to ? "No one matches this filter." : "Names partners add under Leads & invites appear here."} />
      ) : (
        <ul className="space-y-4">
          {rows.map((p) => {
            const s = prospectState(p);
            const partner = p.agent.user.name ?? "Partner";
            const text = inviteText({ kind: p.kind, name: p.name, agentCode: p.agent.agentCode, partner }, settings.siteName);
            return (
              <li key={p.id} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-lg font-bold text-ink">
                      {p.name}
                      <Pill tone={PILL[s]}>{PROSPECT_STATE_LABEL[s]}</Pill>
                      <Pill tone="violet">{isProspectKind(p.kind) ? PROSPECT_KIND_LABEL[p.kind] : p.kind}</Pill>
                    </p>
                    <p className="font-semibold text-slate-700">{p.phone}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {p.calledFrom ? `Called the office from ${p.calledFrom} · Given to` : "Added by"}{" "}
                      <Link href={`/admin/people/${p.agent.userId}`} className="font-semibold text-brand-700 hover:underline">
                        {partner}
                      </Link>
                      {[p.agent.agentCode, p.agent.user.phone].filter(Boolean).map((x) => ` · ${x}`)}
                    </p>
                    <p className="text-xs text-slate-400">
                      Added {dt(p.createdAt)}
                      {p.contactedAt && ` · Contacted ${dt(p.contactedAt)}`}
                      {p.joinedAt && ` · Joined ${dt(p.joinedAt)}${p.stopReason === "AUTO_MATCH" ? " (matched by number)" : ""}`}
                      {p.stoppedAt && ` · Closed ${dt(p.stoppedAt)}`}
                      {p.joinedUserId && (
                        <>
                          {" · "}
                          <Link href={`/admin/people/${p.joinedUserId}`} className="font-semibold text-brand-700 hover:underline">
                            Open their account
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={`tel:${p.phone}`} className={btnPrimary}>
                      <PhoneCall className="h-4 w-4" /> Call
                    </a>
                    <a href={`https://wa.me/${p.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                      <MessageCircle className="h-4 w-4" /> WhatsApp
                    </a>
                  </div>
                </div>
                {/* The key starts the form afresh when somebody else, or the person joining, changed the row. */}
                <form key={`${s}|${p.adminNote}`} action={updateProspectAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="was" value={s} />
                  <select name="state" defaultValue={s} aria-label={`Status of ${p.name}`} className={`${inputCls} !w-40`}>
                    {STATES.map((x) => (
                      <option key={x} value={x}>
                        {PROSPECT_STATE_LABEL[x]}
                      </option>
                    ))}
                  </select>
                  <input name="note" defaultValue={p.adminNote ?? ""} maxLength={1000} aria-label={`Note about ${p.name}`} placeholder="What happened? The partner sees this note" className={`${inputCls} min-w-52 !w-auto flex-1`} />
                  <button className={btnPrimary}>Save</button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
