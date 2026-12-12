"use client";

import { useState } from "react";
import { Check, Copy, Landmark, Printer, RotateCcw } from "lucide-react";
import { amountInWords } from "@/lib/amountInWords";
import { DonutChart } from "@/components/ui/DonutChart";

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

/** The amount in words under a figure: "Fifty Lakh Rupees". */
function Words({ n, className = "" }: { n: number; className?: string }) {
  const w = amountInWords(n);
  return w ? <span className={`mt-0.5 block text-[11px] font-normal leading-snug opacity-70 ${className}`}>{w}</span> : null;
}

type Buyer = "MALE" | "FEMALE" | "JOINT";

type StateRate = {
  id: string;
  name: string;
  /** Stamp duty % for a man, a woman, and a man + woman jointly. */
  male: number;
  female: number;
  joint: number;
  /** A woman's (and joint) concession applies only up to this property value. */
  concessionUpTo?: number;
  /** Registration fee % of the value, and its cap in ₹ if the state has one. */
  reg: number;
  regCap?: number;
  note?: string;
};

/**
 * Indicative residential rates (urban areas). Duty is on the higher of the agreement value and the circle rate.
 * Kept in one table so it is easy to correct; the form also lets the user edit both percentages.
 */
const STATES: StateRate[] = [
  { id: "UP", name: "Uttar Pradesh", male: 7, female: 6, joint: 6.5, concessionUpTo: 1_00_00_000, reg: 1, note: "Women get 1% off on property up to ₹1 crore." },
  { id: "DL", name: "Delhi", male: 6, female: 4, joint: 5, reg: 1 },
  { id: "HR", name: "Haryana", male: 7, female: 5, joint: 6, reg: 1, regCap: 50_000, note: "Urban rate; registration is a slab fee of up to ₹50,000." },
  { id: "PB", name: "Punjab", male: 7, female: 5, joint: 6, reg: 1, regCap: 2_00_000 },
  { id: "RJ", name: "Rajasthan", male: 6, female: 5, joint: 5.5, reg: 1 },
  { id: "MH", name: "Maharashtra", male: 6, female: 5, joint: 6, reg: 1, regCap: 30_000, note: "Includes 1% metro cess in Mumbai, Pune and other metro areas; women get 1% off." },
  { id: "KA", name: "Karnataka", male: 5, female: 5, joint: 5, reg: 1 },
  { id: "TN", name: "Tamil Nadu", male: 7, female: 7, joint: 7, reg: 2 },
  { id: "TS", name: "Telangana", male: 5.5, female: 5.5, joint: 5.5, reg: 0.5, note: "Includes transfer duty." },
  { id: "GJ", name: "Gujarat", male: 4.9, female: 4.9, joint: 4.9, reg: 1, note: "Women are usually exempt from the registration fee." },
  { id: "WB", name: "West Bengal", male: 6, female: 6, joint: 6, reg: 1, note: "7% above ₹1 crore in urban areas." },
  { id: "MP", name: "Madhya Pradesh", male: 7.5, female: 7.5, joint: 7.5, reg: 3 },
];

const BUYERS: { id: Buyer; label: string }[] = [
  { id: "MALE", label: "Male" },
  { id: "FEMALE", label: "Female" },
  { id: "JOINT", label: "Joint (male + female)" },
];

function defaultRates(state: StateRate, buyer: Buyer, value: number) {
  const concession = state.concessionUpTo === undefined || value <= state.concessionUpTo;
  const duty = buyer === "MALE" || !concession ? state.male : buyer === "FEMALE" ? state.female : state.joint;
  const reg = state.id === "GJ" && buyer === "FEMALE" ? 0 : state.reg;
  return { duty, reg };
}

/**
 * Stamp duty and registration on a property purchase, by state and buyer. The percentages start from the state's
 * usual rate and can be edited, since local cess, slabs and circle rates vary.
 */
/** `bare` drops the section and heading, for use inside CalculatorTabs. */
export function StampDutyCalculator({ bare = false }: { bare?: boolean } = {}) {
  const [value, setValue] = useState("5000000");
  const [stateId, setStateId] = useState("UP");
  const [buyer, setBuyer] = useState<Buyer>("MALE");
  // null = use the state's rate; a string = the user's own figure.
  const [dutyEdit, setDutyEdit] = useState<string | null>(null);
  const [regEdit, setRegEdit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const v = Number(value) > 0 ? Number(value) : 0;
  const state = STATES.find((s) => s.id === stateId) ?? STATES[0];
  const defaults = defaultRates(state, buyer, v);
  const dutyPct = dutyEdit !== null ? Number(dutyEdit) || 0 : defaults.duty;
  const regPct = regEdit !== null ? Number(regEdit) || 0 : defaults.reg;
  const duty = (v * dutyPct) / 100;
  const regRaw = (v * regPct) / 100;
  const reg = regEdit === null && state.regCap ? Math.min(regRaw, state.regCap) : regRaw;
  const taxes = duty + reg;
  const total = v + taxes;
  const effective = v ? (taxes / v) * 100 : 0;

  const changeState = (id: string) => {
    setStateId(id);
    setDutyEdit(null);
    setRegEdit(null);
  };
  const changeBuyer = (b: Buyer) => {
    setBuyer(b);
    setDutyEdit(null);
    setRegEdit(null);
  };
  const reset = () => {
    setValue("5000000");
    changeState("UP");
    setBuyer("MALE");
  };

  const summary = [
    "Stamp Duty & Registration",
    `State: ${state.name}`,
    `Buyer: ${BUYERS.find((b) => b.id === buyer)?.label}`,
    `Property value: ${inr(v)}`,
    `Stamp duty (${dutyPct}%): ${inr(duty)}`,
    `Registration fee (${regPct}%${reg < regRaw ? `, capped at ${inr(state.regCap ?? 0)}` : ""}): ${inr(reg)}`,
    `Total taxes: ${inr(taxes)} (${effective.toFixed(2)}%)`,
    `Total cost: ${inr(total)}`,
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
    const w = window.open("", "_blank", "width=700,height=800");
    if (!w) return;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    w.document.write(`<!DOCTYPE html><html><head><title>Stamp Duty</title><style>
      body{font-family:system-ui,sans-serif;padding:32px;color:#0f172a}h1{font-size:22px;margin:0 0 16px}
      pre{font:14px/1.7 system-ui,sans-serif;white-space:pre-wrap}</style></head><body>
      <h1>Stamp Duty &amp; Registration</h1><pre>${esc(summary)}</pre></body></html>`);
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
            <h3 className="text-lg font-bold text-ink">Property details</h3>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-sm font-semibold text-slate-700">Property value</label>
                <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                  <span className="pl-3 text-sm font-bold text-brand-700">₹</span>
                  <input type="number" min={0} step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 5000000"
                    className="w-full bg-transparent px-2 py-2.5 text-sm font-bold text-brand-700 outline-none" aria-label="Property value" />
                  {value !== "" && (
                    <button type="button" aria-label="Clear value" title="Clear" onClick={() => setValue("")}
                      className="mr-2 flex h-6 w-6 items-center justify-center rounded-full text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                      ×
                    </button>
                  )}
                </div>
                <Words n={v} className="text-xs font-semibold text-brand-700" />
                <p className="mt-1 text-xs text-slate-400">Use the agreement value or the circle rate, whichever is higher.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="text-sm font-semibold text-slate-700">State</label>
                <select value={stateId} onChange={(e) => changeState(e.target.value)} className={`${inputCls} mt-1.5`} aria-label="State">
                  {STATES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <span className="text-sm font-semibold text-slate-700">Buyer</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {BUYERS.map((b) => (
                    <button key={b.id} type="button" onClick={() => changeBuyer(b.id)} aria-pressed={buyer === b.id}
                      className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${buyer === b.id ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-700">Stamp duty (%)</label>
                <input type="number" min={0} max={20} step={0.1} value={dutyEdit ?? String(defaults.duty)} onChange={(e) => setDutyEdit(e.target.value)} className={`${inputCls} mt-1.5`} aria-label="Stamp duty percent" />
              </div>
              <div>
                <label className="text-sm font-semibold text-slate-700">Registration fee (%)</label>
                <input type="number" min={0} max={10} step={0.1} value={regEdit ?? String(defaults.reg)} onChange={(e) => setRegEdit(e.target.value)} className={`${inputCls} mt-1.5`} aria-label="Registration fee percent" />
              </div>
            </div>
            {state.note && <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-xs text-brand-800">{state.note}</p>}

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
              <span className="text-xs font-bold uppercase tracking-widest text-slate-300">Stamp duty + registration</span>
              <div className="mt-1 text-4xl font-black text-gold-300">{inr(taxes)}</div>
              <Words n={taxes} className="text-sm text-slate-200" />
              <p className="mt-1 text-sm text-slate-300">{effective.toFixed(2)}% of the property value</p>

              <div className="mt-6">
                <DonutChart
                  title="Taxes"
                  big={`${effective.toFixed(1)}%`}
                  note="of property value"
                  segments={[
                    { label: "Property price", value: v, color: "var(--color-brand-600, #2563eb)" },
                    { label: "Stamp duty", value: duty, color: "#f59e0b" },
                    { label: "Registration", value: reg, color: "#10b981" },
                  ]}
                />
              </div>

              <dl className="mt-6 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-300">Property value</dt>
                  <dd className="font-bold text-right">{inr(v)}<Words n={v} /></dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-300">Stamp duty ({dutyPct}%)</dt>
                  <dd className="font-bold text-gold-300 text-right">{inr(duty)}<Words n={duty} /></dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-300">
                    Registration ({regPct}%{reg < regRaw ? `, max ${inr(state.regCap ?? 0)}` : ""})
                  </dt>
                  <dd className="font-bold text-gold-300 text-right">{inr(reg)}<Words n={reg} /></dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-white/15 pt-3 text-base">
                  <dt className="shrink-0">Total cost</dt>
                  <dd className="font-black text-right">{inr(total)}<Words n={total} /></dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Indicative residential rates for urban areas. Local cess, slabs, rural rates and circle rates vary, so confirm the
          final figure with the sub-registrar office or your lawyer before paying. Banks usually do not include stamp duty
          in the home loan.
        </p>
    </>
  );
  if (bare) return body;

  return (
    <section id="stamp-duty-calculator" className="scroll-mt-24 border-y border-slate-200/70 bg-gradient-to-b from-brand-50/50 to-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
            <Landmark className="h-3.5 w-3.5" /> Buying costs
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">Stamp Duty &amp; Registration Calculator</h2>
          <p className="mt-2 text-sm text-slate-500">See the stamp duty, registration fee and total cost of buying a property in your state.</p>
        </div>

        {body}
      </div>
    </section>
  );
}
