"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, MessageCircle, PhoneCall, UserPlus } from "lucide-react";
import { addProspectAction, markProspectJoinedAction, type ProspectActionState } from "@/app/agent/prospects/actions";
import type { StatusInfo } from "@/lib/statusReason";

export type ProspectKind = "CP_JOINING" | "RENT_OUT" | "SALE";

export type ProspectRow = {
  id: string;
  kind: ProspectKind;
  name: string;
  phone: string;
  status: string; // ACTIVE | JOINED | STOPPED
  createdAt: string;
  statusInfo: StatusInfo;
  /** The WhatsApp text for a person our office gave to this partner, who calls them. Null: our team contacts them. */
  invite: string | null;
};

const TABS: { kind: ProspectKind; label: string; hint: string }[] = [
  { kind: "CP_JOINING", label: "Channel Partner Joining", hint: "Add people who could join as Channel Partners. Our team will contact them. When they join with this number you get the referral commission." },
  { kind: "RENT_OUT", label: "Property Rent Out", hint: "Add owners who want to rent out a property. Our team will contact them." },
  { kind: "SALE", label: "Property Sale", hint: "Add owners who want to sell a property. Our team will contact them." },
];

const TONE = { ok: "bg-emerald-100 text-emerald-700", wait: "bg-amber-100 text-amber-800", bad: "bg-rose-100 text-rose-700" };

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
    if (!confirm(`Mark ${name} as joined?`)) return;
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

      <form ref={formRef} action={formAction} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input type="hidden" name="kind" value={tab} />
        <input name="name" required placeholder="Name" className="min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none" />
        <input
          name="phone"
          required
          inputMode="numeric"
          placeholder="Mobile number"
          className="min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button type="submit" disabled={adding} className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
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
                <p className="mt-1 text-xs text-slate-600">
                  <span className={`mr-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${TONE[r.statusInfo.tone]}`}>
                    {r.statusInfo.tone === "ok" && <CheckCircle2 className="h-3 w-3" />}
                    {r.statusInfo.label}
                  </span>
                  {r.statusInfo.reason}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">Added {when(r.createdAt)}</p>
              </div>
              {r.invite && (
                <>
                  <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700">
                    <PhoneCall className="h-3.5 w-3.5" /> Call
                  </a>
                  <a
                    href={`https://wa.me/${r.phone.replace(/\D/g, "")}?text=${encodeURIComponent(r.invite)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                </>
              )}
              {r.status === "ACTIVE" && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => stop(r.id, r.name)}
                  className="cursor-pointer rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                >
                  Mark joined
                </button>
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
