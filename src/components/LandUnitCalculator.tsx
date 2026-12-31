"use client";

import { useState } from "react";
import { Check, Copy, Printer, RotateCcw, Ruler } from "lucide-react";
import { amountInWords, shortInr } from "@/lib/amountInWords";
import { DonutChart } from "@/components/ui/DonutChart";
import { AREA_UNIT_OPTIONS, AREA_UNIT_SHORT, AREA_UNIT_SQFT, areaInUnit, formatArea, sqftOfArea } from "@/lib/propertyTypeSpec";

// Under ₹100 the paise are kept: a cheap rate per sq ft must not read ₹0.
const inr = (n: number) => "₹" + (n < 100 ? Math.round(n * 100) / 100 : Math.round(n)).toLocaleString("en-IN");

/** The amount in words under a figure: "Fifty Lakh Rupees". */
function Words({ n, className = "" }: { n: number; className?: string }) {
  const w = amountInWords(n);
  return w ? <span className={`mt-0.5 block text-[11px] font-normal leading-snug opacity-70 ${className}`}>{w}</span> : null;
}
const unitLabel = (u: string) => AREA_UNIT_OPTIONS.find((o) => o.value === u)?.label ?? u;

/**
 * Indian land unit converter with land valuation: an area in any unit (Gaj, Bigha UP or WB, Guntha, Kanal, …) shown
 * in every other unit, and, given a rate per that unit, the total price and the equivalent rate per sq ft and per gaj.
 * Uses the same factors as the listing forms (AREA_UNIT_SQFT in src/lib/propertyTypeSpec.ts).
 */
/** `bare` drops the section and heading, for use inside CalculatorTabs. */
export function LandUnitCalculator({ bare = false }: { bare?: boolean } = {}) {
  const [qty, setQty] = useState("500");
  const [unit, setUnit] = useState("GAJ");
  const [rate, setRate] = useState("25000");
  const [copied, setCopied] = useState(false);

  const sqft = sqftOfArea(qty, unit);
  const rateNum = Number(rate) > 0 ? Number(rate) : 0;
  const total = sqft !== null && rateNum ? Number(qty) * rateNum : 0;
  const perSqft = total && sqft ? total / sqft : 0;
  const perGaj = perSqft * 9;
  // A rough buying cost for the ring: Uttar Pradesh's usual 7% stamp duty + 1% registration (the Stamp Duty tab has every state).
  const estDuty = total * 0.07;
  const estReg = total * 0.01;
  const rows = AREA_UNIT_OPTIONS.filter((o) => o.value !== unit).map((o) => ({ label: o.label, value: sqft === null ? null : areaInUnit(sqft, o.value), short: AREA_UNIT_SHORT[o.value], price: perSqft * AREA_UNIT_SQFT[o.value] }));

  const reset = () => {
    setQty("500");
    setUnit("GAJ");
    setRate("25000");
  };

  const summary = [
    "Property Value Calculator",
    `Area: ${qty || 0} ${unitLabel(unit)}`,
    ...(total ? [`Rate: ${inr(rateNum)} per ${AREA_UNIT_SHORT[unit]}`, `Total value: ${inr(total)}`, `Rate per sq ft: ${inr(perSqft)}`, `Rate per gaj: ${inr(perGaj)}`] : []),
    ...rows.map((r) => `${r.label}: ${r.value === null ? "—" : formatArea(r.value)}${r.price ? ` (${inr(r.price)} per ${r.short})` : ""}`),
  ].join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  const print = () => {
    const w = window.open("", "_blank", "width=700,height=900");
    if (!w) return;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    w.document.write(`<!DOCTYPE html><html><head><title>Property Value Calculator</title><style>
      body{font-family:system-ui,sans-serif;padding:32px;color:#0f172a}h1{font-size:22px;margin:0 0 16px}
      pre{font:14px/1.7 system-ui,sans-serif;white-space:pre-wrap}</style></head><body>
      <h1>Property Value Calculator</h1><pre>${esc(summary)}</pre></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-brand-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
  const btnCls = "inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50";

  const body = (
    <>
        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8 lg:col-span-7">
            <h3 className="text-lg font-bold text-ink">Land measurement</h3>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <label className="text-sm font-semibold text-slate-700">Land area quantity</label>
                <div className="relative mt-1.5">
                  <input type="number" min={0} step="any" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 500" className={`${inputCls} pr-9`} aria-label="Land area quantity" />
                  {qty !== "" && (
                    <button type="button" aria-label="Clear area" title="Clear" onClick={() => setQty("")}
                      className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                      ×
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-700">Unit</label>
                <select value={unit} onChange={(e) => setUnit(e.target.value)} className={`${inputCls} mt-1.5`} aria-label="Unit">
                  {AREA_UNIT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-sm font-semibold text-slate-700">
                  Rate per {AREA_UNIT_SHORT[unit]} <span className="font-normal text-slate-400">(optional, for valuation)</span>
                </label>
                <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                  <span className="pl-3 text-sm font-bold text-brand-700">₹</span>
                  <input type="number" min={0} step="any" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="e.g. 25000"
                    className="w-full bg-transparent px-2 py-2.5 text-sm font-bold text-brand-700 outline-none" aria-label="Rate per unit" />
                </div>
                <Words n={rateNum} className="text-xs font-semibold text-brand-700" />
              </div>
            </div>

            <h4 className="mt-8 text-sm font-bold uppercase tracking-wider text-slate-400">Converted area and price</h4>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {rows.map((r) => (
                <div key={r.label} className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm">
                  <dt className="text-slate-500">{r.label}</dt>
                  <dd className="text-right font-bold text-ink">
                    {r.value === null ? "—" : formatArea(r.value)}
                    {r.price > 0 && <span className="block text-xs font-semibold text-brand-700">{inr(r.price)} per {r.short}</span>}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-wrap gap-2">
              <button type="button" onClick={reset} className={btnCls}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
              <button type="button" onClick={copy} className={btnCls}>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy result"}
              </button>
              <button type="button" onClick={print} className={btnCls}>
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[28px] bg-brand-950 p-6 text-white shadow-soft sm:p-8 lg:col-span-5">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/40 blur-3xl" />
            <div className="relative">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-300">Total land value</span>
              <div className="mt-1 text-4xl font-black text-neon-300">{total ? inr(total) : "₹—"}</div>
              <Words n={total} className="text-sm text-slate-200" />

              <div className="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-white/10 p-4">
                <div>
                  <p className="text-xs text-slate-300">Square feet</p>
                  <p className="text-2xl font-black">{sqft === null ? "—" : formatArea(areaInUnit(sqft, "SQFT"))}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-300">Gaj (sq yards)</p>
                  <p className="text-2xl font-black text-emerald-300">{sqft === null ? "—" : formatArea(areaInUnit(sqft, "GAJ"))}</p>
                </div>
              </div>

              <div className="mt-6">
                <DonutChart
                  title="Buying cost"
                  big={total ? shortInr(total + estDuty + estReg) : "—"}
                  note="with stamp duty"
                  segments={[
                    { label: "Land price", value: total, color: "var(--color-brand-600, #2563eb)" },
                    { label: "Stamp duty (7%)", value: estDuty, color: "#f59e0b" },
                    { label: "Registration (1%)", value: estReg, color: "#10b981" },
                  ]}
                />
                <p className="mt-2 text-[11px] text-slate-300">
                  Estimate at Uttar Pradesh rates.{" "}
                  <a href="#stamp-duty-calculator" className="font-semibold text-neon-300 hover:underline">
                    Check your state
                  </a>
                </p>
              </div>

              <dl className="mt-6 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-300">Rate per sq ft</dt>
                  <dd className="font-bold text-right">{perSqft ? inr(perSqft) : "—"}<Words n={perSqft} /></dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-300">Rate per gaj</dt>
                  <dd className="font-bold text-neon-300 text-right">{perGaj ? inr(perGaj) : "—"}<Words n={perGaj} /></dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-white/15 pt-3 text-base">
                  <dt className="shrink-0">Acre</dt>
                  <dd className="font-black">{sqft === null ? "—" : formatArea(areaInUnit(sqft, "ACRE"))}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          1 Gaj = 9 sq ft · 1 Acre = 43,560 sq ft · Bigha (UP/MP pucca) = 27,225 sq ft · Bigha (WB/Bihar) = 14,400 sq ft ·
          Guntha = 1,089 sq ft · Kanal = 5,445 sq ft · Marla = 272.25 sq ft. Local measures can differ by district; check the
          land record (khatauni / 7/12) for the exact area.
        </p>
    </>
  );
  if (bare) return body;

  return (
    <section id="land-unit-converter" className="scroll-mt-24 bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
            <Ruler className="h-3.5 w-3.5" /> Land tools
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">Property Value Calculator</h2>
          <p className="mt-2 text-sm text-slate-500">
            Convert Gaj, Bigha, Guntha, Kanal, Marla, Acre and more, and work out the total land price from the rate.
          </p>
        </div>

        {body}
      </div>
    </section>
  );
}
