"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { BellOff, CheckCircle2, MessageCircle, UserPlus } from "lucide-react";
import { addProspectAction, markProspectJoinedAction, type ProspectActionState } from "@/app/agent/prospects/actions";

export type ProspectKind = "CP_JOINING" | "RENT_OUT" | "SALE";

export type ProspectRow = {
  id: string;
  kind: ProspectKind;
  name: string;
  phone: string;
  status: string; // ACTIVE | JOINED | STOPPED
  stopReason: string | null;
  createdAt: string;
  sent: number;
  total: number;
  nextAt: string | null;
};

const TABS: { kind: ProspectKind; label: string; hint: string }[] = [
  { kind: "CP_JOINING", label: "Channel Partner Joining", hint: "Add people who could join as Channel Partners. The company sends them joining reminders until they pay the ₹1,000 joining fee. When they join you get the referral commission." },
  { kind: "RENT_OUT", label: "Property Rent Out", hint: "Add owners who want to rent out a property. The company sends them reminders until they post their property." },
  { kind: "SALE", label: "Property Sale", hint: "Add owners who want to sell a property. The company sends them reminders until they post their property." },
];

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function ProspectBoard({ rows, compact = false }: { rows: ProspectRow[]; compact?: boolean }) {
  const [tab, setTab] = useState<ProspectKind>("CP_JOINING");
  const [state, formAction, adding] = useActionState<ProspectActionState, FormData>(addProspectAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  const current = TABS.find((t) => t.kind === tab)!;
  const list = rows.filter((r) => r.kind === tab);
  const shown = compact ? list.slice(0, 5) : list;

  function stop(id: string, name: string) {
    if (!confirm(`Mark ${name} as joined and stop all their messages?`)) return;
    setRowError(null);
    startTransition(async () => {
      const r = await markProspectJoinedAction(id);
      if (r.error) setRowError(r.error);
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div role="tablist" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((t) => {
          const count = rows.filter((r) => r.kind === t.kind && r.status === "ACTIVE").length;
          return (
            <button
              key={t.kind}
              role="tab"
              aria-selected={tab === t.kind}
              onClick={() => setTab(t.kind)}
              className={`rounded-lg px-2 py-2 text-xs font-bold transition sm:text-sm ${tab === t.kind ? "bg-white text-blue-700 shadow" : "text-slate-500 hover:text-slate-800"}`}
            >
              {t.label}
              {count > 0 && <span className="ml-1 rounded-full bg-blue-100 px-1.5 text-[10px] text-blue-700">{count}</span>}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-slate-500">{current.hint}</p>

      <form ref={formRef} action={formAction} className="mt-3 flex flex-wrap gap-2">
        <input type="hidden" name="kind" value={tab} />
        <input name="name" required placeholder="Name" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
        <input
          name="phone"
          required
          inputMode="numeric"
          placeholder="Mobile number"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button type="submit" disabled={adding} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          <UserPlus className="h-4 w-4" /> {adding ? "Adding…" : "Add"}
        </button>
      </form>
      {state.error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {rowError && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{rowError}</p>}

      {shown.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-400">Nobody added here yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">
                  {r.name} <a href={`tel:${r.phone}`} className="ml-1 text-sm font-medium text-blue-600">{r.phone}</a>
                </p>
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <MessageCircle className="h-3.5 w-3.5" />
                  {r.sent}/{r.total} messages sent
                  {r.status === "ACTIVE" && r.nextAt ? ` · next ${when(r.nextAt)}` : ""} · added {when(r.createdAt)}
                </p>
              </div>
              {r.status === "ACTIVE" ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => stop(r.id, r.name)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                >
                  <BellOff className="h-3.5 w-3.5" /> Mark Joined / Stop Shoot
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {r.status === "JOINED" ? (r.stopReason === "AUTO_MATCH" ? "Joined (auto)" : "Joined") : "Stopped"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {compact && list.length > shown.length && (
        <a href="/agent/prospects" className="mt-2 block text-center text-sm font-semibold text-blue-600 hover:underline">
          See all {list.length}
        </a>
      )}
    </section>
  );
}
