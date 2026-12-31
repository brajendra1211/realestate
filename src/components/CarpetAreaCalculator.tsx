"use client";

import { useState } from "react";
import { Copy, Check, Printer, RotateCcw } from "lucide-react";
import { calculateCarpet, type CarpetInput } from "@/lib/carpetArea";
import MoneyInput from "./MoneyInput";
import { ConstructionCost } from "./ConstructionCost";

const DEFAULTS: CarpetInput = { mode: "exact", sba: 1500, carpet: 1050, loading: 35, rate: 8000, extras: 600000, taxPct: 11 };

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const sqft = (n: number) => `${Math.round(n).toLocaleString("en-IN")} sq.ft`;
const box = "w-full rounded-xl border border-slate-200 px-3 py-2 text-right text-sm font-semibold focus:border-blue-500 focus:outline-none";
const card = "rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8";

/** RERA carpet area vs super built-up area: loading % and what a usable sq ft really costs. */
export function CarpetAreaCalculator() {
  const [v, setV] = useState(DEFAULTS);
  const [copied, setCopied] = useState(false);
  const [construction, setConstruction] = useState(false);
  const set = <K extends keyof CarpetInput>(k: K, value: CarpetInput[K]) => setV((p) => ({ ...p, [k]: value }));
  const r = calculateCarpet(v);

  const modeSelect = (
    <label className="block text-xs font-medium text-slate-600">
      Input Mode
      <select
        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold"
        value={construction ? "construction" : v.mode}
        onChange={(e) => {
          setConstruction(e.target.value === "construction");
          if (e.target.value !== "construction") set("mode", e.target.value as CarpetInput["mode"]);
        }}
      >
        <option value="exact">Compare RERA Carpet vs Super Built-Up Area</option>
        <option value="loading">Estimate Carpet Area from Super Built-Up &amp; Loading %</option>
        <option value="construction">Land and Building Construction Cost</option>
      </select>
    </label>
  );
  if (construction) return <ConstructionCost modeSelect={modeSelect} />;

  const rows: [string, string][] = [
    ["Super Built-Up Area (Billed)", sqft(r.sba)],
    ["RERA Carpet Area (Usable)", sqft(r.carpet)],
    ["Non-Usable / Common Area Share", `${sqft(r.common)} (${r.loadingPct.toFixed(1)}% loading)`],
    ["Cost of Common Loading Space", inr(r.commonCost)],
    ["Agreement Value (Base + Extras)", inr(r.agreement)],
    ["Taxes (GST + Stamp Duty)", inr(r.taxes)],
    ["Effective Base Rate / Carpet sq.ft", `${inr(r.baseRate)} / sq.ft`],
    ["True All-In Rate / Carpet sq.ft", `${inr(r.trueRate)} / sq.ft`],
  ];

  const slider = (label: string, k: "sba" | "carpet" | "loading" | "rate", min: number, max: number, step: number) => (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-slate-600">{label}</span>
        <div className="w-28">
          <input type="number" min={0} step="any" aria-label={label} className={box} value={v[k] || ""} onChange={(e) => set(k, Number(e.target.value))} />
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} aria-label={`${label} slider`} className="mt-2 w-full accent-blue-600" value={v[k]} onChange={(e) => set(k, Number(e.target.value))} />
    </div>
  );

  const copy = async () => {
    await navigator.clipboard.writeText(["Carpet Area & Loading", ...rows.map(([k, x]) => `${k}: ${x}`)].join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const print = () => {
    const w = window.open("", "_blank", "width=800,height=700");
    if (!w) return;
    w.document.write(
      `<!DOCTYPE html><html><head><title>Carpet Area & Loading</title><style>body{font-family:sans-serif;padding:24px}table{border-collapse:collapse;width:100%}td{border:1px solid #cbd5e1;padding:8px}td+td{text-align:right}</style></head><body><h1>Carpet Area &amp; Loading</h1><table>${rows.map(([k, x]) => `<tr><td>${k}</td><td>${x}</td></tr>`).join("")}</table></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  };

  const action = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50";

  return (
    <div className="mt-10 grid items-start gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className={`${card} space-y-5`}>
          <h3 className="text-lg font-bold uppercase text-ink">Property area details</h3>
          {modeSelect}
          {slider("Super Built-Up Area (sq.ft)", "sba", 400, 5000, 50)}
          {v.mode === "exact" ? slider("RERA Carpet Area (sq.ft)", "carpet", 250, 4000, 25) : slider("Builder Loading (%)", "loading", 0, 80, 1)}
          {slider("Quoted Rate (₹ / sq.ft on SBA)", "rate", 2000, 30000, 250)}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-600">
              Parking / PLC / Club (₹)
              <MoneyInput type="number" min={0} className={`${box} mt-1`} value={v.extras || ""} onChange={(e) => set("extras", Number(e.target.value))} />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              GST + Stamp Duty (%)
              <input type="number" min={0} step="any" className={`${box} mt-1`} value={v.taxPct || ""} onChange={(e) => set("taxPct", Number(e.target.value))} />
            </label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-2xl bg-blue-600 p-4 text-white">
            <p className="text-xs font-semibold uppercase">Builder Loading %</p>
            <p className="mt-1 text-2xl font-black">{r.loadingPct.toFixed(1)}%</p>
          </div>
          <div className="rounded-2xl bg-emerald-600 p-4 text-white">
            <p className="text-xs font-semibold uppercase">Usable Carpet Efficiency</p>
            <p className="mt-1 text-2xl font-black">{r.efficiencyPct.toFixed(1)}%</p>
          </div>
        </div>
      </div>

      <div className={`${card} lg:col-span-7`}>
        <h3 className="text-lg font-bold text-ink">Usable Space &amp; Cost Reality Check</h3>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">True cost per RERA carpet sq.ft</p>
            <p className="text-3xl font-black text-ink">{inr(r.trueRate)} / sq.ft</p>
            <p className="text-sm font-semibold text-blue-600">Total All-In Cost (incl. Taxes &amp; Extras): {inr(r.total)}</p>
          </div>
          <div className="rounded-xl border-l-4 border-rose-500 bg-slate-50 px-4 py-2">
            <p className="text-[10px] font-bold uppercase text-slate-500">Loading markup verdict</p>
            <p className="text-sm font-bold text-slate-800">{r.verdict}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-between gap-3 text-[11px] font-bold uppercase">
          <span className="text-blue-600">Usable carpet: {sqft(r.carpet)}</span>
          <span className="text-amber-600">Loading area: {sqft(r.common)}</span>
        </div>
        <div className="mt-2 flex h-5 overflow-hidden rounded-full bg-amber-400">
          <div className="bg-blue-500" style={{ width: `${r.efficiencyPct}%` }} />
        </div>
        <h4 className="mt-6 font-bold text-ink">Area &amp; Cost Breakdown</h4>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-slate-500">
              <th className="px-3 py-2 text-left">Metric</th>
              <th className="px-3 py-2 text-right">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, x], i) => (
              <tr key={k} className={`border-b border-slate-100 ${i >= 6 ? "bg-slate-50 font-bold text-slate-900" : "text-slate-700"}`}>
                <td className="px-3 py-2.5">{k}</td>
                <td className="px-3 py-2.5 text-right">{x}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
          <strong>Negotiation Insight:</strong> The quoted rate is {inr(v.rate)}/sq.ft on Super Built-Up Area. With {r.loadingPct.toFixed(1)}% loading, extras and taxes, you really pay <strong>{inr(r.trueRate)} per usable carpet sq.ft</strong>.
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={() => setV(DEFAULTS)} className={action}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <button type="button" onClick={copy} className={action}>
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy result"}
          </button>
          <button type="button" onClick={print} className={action}>
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>
    </div>
  );
}
