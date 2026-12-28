"use client";

import { useActionState, useMemo, useState } from "react";
import { Users, X } from "lucide-react";
import { sendToPartnersAction } from "./actions";

export type PickerAgent = {
  id: string;
  name: string;
  code: string | null;
  city: string | null;
  pincodes: string[];
  alertsOn: boolean;
};

const areaOf = (a: PickerAgent) => {
  const city = (a.city ?? "").trim();
  return city ? city.charAt(0).toUpperCase() + city.slice(1).toLowerCase() : "Area not set";
};

/** Choose many partners at once, grouped area-wise, then buzz them or assign the lead to them directly. */
export function PartnerPicker({
  interestId,
  agents,
  leadCity,
  takenIds,
  slotsLeft,
}: {
  interestId: string;
  agents: PickerAgent[];
  leadCity: string | null;
  takenIds: string[];
  slotsLeft: number;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("ALL");
  const [result, formAction, pending] = useActionState(sendToPartnersAction, null);

  const lead = (leadCity ?? "").trim().toLowerCase();
  // Every area with its partner count; the lead's own area comes first.
  const areas = useMemo(() => {
    const map = new Map<string, PickerAgent[]>();
    for (const a of agents) map.set(areaOf(a), [...(map.get(areaOf(a)) ?? []), a]);
    return [...map.entries()].sort(
      (a, b) => Number(b[0].toLowerCase() === lead) - Number(a[0].toLowerCase() === lead) || b[1].length - a[1].length || a[0].localeCompare(b[0]),
    );
  }, [agents, lead]);

  const q = query.trim().toLowerCase();
  const matches = (a: PickerAgent) => !q || `${a.name} ${a.code ?? ""} ${a.city ?? ""} ${a.pincodes.join(" ")}`.toLowerCase().includes(q);
  const shown = areas
    .filter(([name]) => area === "ALL" || area === name)
    .map(([name, list]) => [name, list.filter(matches)] as const)
    .filter(([, list]) => list.length > 0);

  const setMany = (list: PickerAgent[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const a of list) {
        if (takenIds.includes(a.id)) continue;
        if (on) next.add(a.id);
        else next.delete(a.id);
      }
      return next;
    });

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-bold transition ${active ? "bg-ink text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand-600"}`;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
      >
        <Users className="h-4 w-4" /> Choose partners (area wise)
      </button>
    );
  }

  return (
    <form action={formAction} className="w-full basis-full rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <input type="hidden" name="id" value={interestId} />
      {[...picked].map((id) => (
        <input key={id} type="hidden" name="agentId" value={id} />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, code, city or pincode"
          className="w-72 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <span className="text-sm font-semibold text-slate-600">{picked.size} selected</span>
        {picked.size > 0 && (
          <button type="button" onClick={() => setPicked(new Set())} className="text-xs font-semibold text-slate-500 hover:underline">
            Clear
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-white" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setArea("ALL")} className={chip(area === "ALL")}>
          All areas ({agents.length})
        </button>
        {areas.map(([name, list]) => (
          <button key={name} type="button" onClick={() => setArea(name)} className={chip(area === name)}>
            {name} ({list.length}){name.toLowerCase() === lead ? " · lead area" : ""}
          </button>
        ))}
      </div>

      <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
        {shown.length === 0 && <p className="text-sm text-slate-500">No approved Prime partner matches.</p>}
        {shown.map(([name, list]) => {
          const free = list.filter((a) => !takenIds.includes(a.id));
          const all = free.length > 0 && free.every((a) => picked.has(a.id));
          return (
            <div key={name} className="rounded-xl border border-slate-200 bg-white p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ink">
                <input type="checkbox" checked={all} disabled={free.length === 0} onChange={(e) => setMany(list, e.target.checked)} className="h-4 w-4 accent-brand-600" />
                {name} · {list.length} partner{list.length === 1 ? "" : "s"} <span className="font-normal text-slate-400">(select all)</span>
              </label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((a) => {
                  const taken = takenIds.includes(a.id);
                  return (
                    <label key={a.id} className={`flex items-start gap-2 rounded-lg border border-slate-100 px-2.5 py-2 text-sm ${taken ? "opacity-60" : "cursor-pointer hover:border-brand-600"}`}>
                      <input type="checkbox" checked={taken || picked.has(a.id)} disabled={taken} onChange={(e) => setMany([a], e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
                      <span>
                        <span className="font-semibold text-ink">{a.name}</span> <span className="text-slate-400">({a.code ?? "—"})</span>
                        <span className="block text-xs text-slate-500">
                          {taken ? "Already on this lead" : a.pincodes.length ? `Pincode ${a.pincodes.join(", ")}` : name}
                          {!a.alertsOn && !taken ? " · buzzer off" : ""}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {takenIds.length === 0 && (
          <button name="mode" value="BUZZ" disabled={pending || picked.size === 0} className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50">
            {pending ? "Sending…" : `Buzz ${picked.size} partner${picked.size === 1 ? "" : "s"}`}
          </button>
        )}
        <button name="mode" value="ASSIGN" disabled={pending || picked.size === 0 || picked.size > slotsLeft} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-ink disabled:opacity-50">
          Assign directly
        </button>
        <span className="text-xs text-slate-500">
          {takenIds.length === 0 ? "Buzz: they get an alert and the first to accept gets the buyer. " : "A partner has accepted. "}Assign: the buyer goes to them at once ({slotsLeft} place{slotsLeft === 1 ? "" : "s"} left). To change a buyer&apos;s partner, assign the new one: the last one assigned helps them with every other property.
        </span>
        {result && <p className={`w-full text-sm font-semibold ${result.ok ? "text-emerald-700" : "text-rose-600"}`}>{result.message}</p>}
      </div>
    </form>
  );
}
