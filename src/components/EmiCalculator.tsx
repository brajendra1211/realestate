"use client";

import { useMemo, useState } from "react";
import { Calculator, Copy, Check, Printer, RotateCcw } from "lucide-react";
import { amountInWords, shortInr } from "@/lib/amountInWords";

const DEFAULTS = { amount: 5000000, rate: 8.5, years: 20 };

const LIMITS = {
  amount: { min: 100000, max: 100000000, step: 50000 },
  rate: { min: 1, max: 30, step: 0.05 },
  years: { min: 1, max: 40, step: 1 },
};

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

/** The amount in words under a figure: "Fifty Lakh Rupees". */
function Words({ n, className = "" }: { n: number; className?: string }) {
  const w = amountInWords(n);
  return w ? <span className={`mt-0.5 block text-[11px] font-normal leading-snug opacity-70 ${className}`}>{w}</span> : null;
}

type YearRow = { year: number; principal: number; interest: number; balance: number };

/** Reducing-balance EMI: E = P·r·(1+r)^n / ((1+r)^n − 1), r = monthly rate, n = months. */
function calculate(amount: number, rate: number, years: number) {
  const n = Math.round(years * 12);
  const r = rate / 12 / 100;
  if (amount <= 0 || n <= 0) return { emi: 0, totalInterest: 0, totalPayment: 0, rows: [] as YearRow[] };

  const emi = r === 0 ? amount / n : (amount * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);

  const rows: YearRow[] = [];
  let balance = amount;
  let yP = 0;
  let yI = 0;
  for (let m = 1; m <= n; m++) {
    const interest = balance * r;
    const principal = Math.min(emi - interest, balance);
    balance = Math.max(balance - principal, 0);
    yP += principal;
    yI += interest;
    if (m % 12 === 0 || m === n) {
      rows.push({ year: Math.ceil(m / 12), principal: yP, interest: yI, balance });
      yP = 0;
      yI = 0;
    }
  }

  const totalPayment = emi * n;
  return { emi, totalInterest: totalPayment - amount, totalPayment, rows };
}

/** Loan cost split (ring) and principal vs interest for every year (stacked bars). */
function Charts({ principal, interest, rows }: { principal: number; interest: number; rows: YearRow[] }) {
  const share = principal + interest > 0 ? (principal / (principal + interest)) * 100 : 0;
  const top = Math.max(...rows.map((r) => r.principal + r.interest));
  const every = Math.ceil(rows.length / 10);
  const key = (color: string, label: string) => (
    <span className="flex items-center gap-1.5">
      <span className={`h-3 w-3 ${color}`} /> {label}
    </span>
  );
  const box = "rounded-2xl border border-slate-100 bg-slate-50/70 p-5";
  const title = "text-center text-xs font-bold uppercase tracking-wider text-slate-500";
  return (
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <div className={box}>
        <h4 className={title}>Loan cost split</h4>
        <svg viewBox="0 0 42 42" className="mx-auto mt-4 h-52 w-52 -rotate-90" role="img" aria-label={`Principal ${Math.round(share)}%, interest ${100 - Math.round(share)}%`}>
          <circle cx="21" cy="21" r="15.9155" fill="none" strokeWidth="6" className="stroke-indigo-500" />
          <circle cx="21" cy="21" r="15.9155" fill="none" strokeWidth="6" className="stroke-blue-600" strokeDasharray={`${share} ${100 - share}`} />
        </svg>
        <div className="mt-4 flex justify-center gap-4 text-xs font-semibold text-slate-600">
          {key("bg-blue-600", "Principal Amount")}
          {key("bg-indigo-500", "Total Interest")}
        </div>
      </div>
      <div className={box}>
        <h4 className={title}>Yearly principal vs interest</h4>
        <div className="mt-4 flex gap-2">
          <div className="flex h-44 flex-col justify-between text-right text-[10px] text-slate-400">
            <span>{shortInr(top)}</span>
            <span>{shortInr(top / 2)}</span>
            <span>₹0</span>
          </div>
          <div className="flex min-w-0 flex-1 gap-px sm:gap-1">
            {rows.map((r, i) => (
              <div key={r.year} className="min-w-0 flex-1" title={`Year ${r.year}: principal ${inr(r.principal)}, interest ${inr(r.interest)}`}>
                <div className="flex h-44 flex-col justify-end">
                  <div className="rounded-t bg-indigo-400" style={{ height: `${(r.interest / top) * 100}%` }} />
                  <div className="bg-blue-600" style={{ height: `${(r.principal / top) * 100}%` }} />
                </div>
                <div className="mt-1 h-4 whitespace-nowrap text-[9px] text-slate-400">{i % every === 0 ? `Yr ${r.year}` : ""}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-2 flex justify-center gap-4 text-xs font-semibold text-slate-600">
          {key("bg-blue-600", "Principal Paid")}
          {key("bg-indigo-400", "Interest Paid")}
        </div>
      </div>
    </div>
  );
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

function Field({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  minLabel,
  maxLabel,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
}) {
  const pct = ((clamp(value, min, max) - min) / (max - min)) * 100;
  // What is in the box, kept as typed: an emptied box stays empty (not "0") and "05" becomes "5".
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // The slider, Reset or leaving the box changed the value: show it (unless the box already says it).
    setShown(value);
    if (Number(text) !== value || text === "") setText(String(value));
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm font-semibold text-slate-700">{label}</label>
        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
          {unit === "₹" && <span className="pl-3 text-sm font-bold text-brand-700">₹</span>}
          <input
            type="number"
            inputMode="decimal"
            value={text}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const raw = e.target.value.replace(/^0+(?=\d)/, "");
              setText(raw);
              onChange(raw === "" ? 0 : Number(raw));
            }}
            onBlur={() => onChange(clamp(value || min, min, max))}
            className="w-32 bg-transparent px-2 py-2 text-right text-sm font-bold text-brand-700 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            aria-label={label}
          />
          {unit !== "₹" && <span className="pr-3 text-sm font-bold text-brand-700">{unit}</span>}
        </div>
      </div>
      {unit === "₹" && <Words n={value} className="text-right text-xs text-slate-600" />}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamp(value, min, max)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full accent-brand-600"
        style={{ background: `linear-gradient(to right, var(--color-brand-600, #2563eb) ${pct}%, #e2e8f0 ${pct}%)` }}
        aria-label={`${label} slider`}
      />
      <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-400">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

/** `bare` drops the section and heading, for use inside CalculatorTabs. */
export function EmiCalculator({ bare = false }: { bare?: boolean } = {}) {
  const [amount, setAmount] = useState(DEFAULTS.amount);
  const [rate, setRate] = useState(DEFAULTS.rate);
  const [years, setYears] = useState(DEFAULTS.years);
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const a = clamp(amount || 0, 0, LIMITS.amount.max);
  const r = clamp(rate || 0, 0, LIMITS.rate.max);
  const y = clamp(years || 0, 0, LIMITS.years.max);
  const { emi, totalInterest, totalPayment, rows } = useMemo(() => calculate(a, r, y), [a, r, y]);

  const reset = () => {
    setAmount(DEFAULTS.amount);
    setRate(DEFAULTS.rate);
    setYears(DEFAULTS.years);
    setShowAll(false);
  };

  const summaryText = [
    "Loan Payment Summary",
    `Loan Amount: ${inr(a)}`,
    `Interest Rate: ${r}% p.a.`,
    `Tenure: ${y} years (${Math.round(y * 12)} months)`,
    `Monthly EMI: ${inr(emi)}`,
    `Total Interest: ${inr(totalInterest)}`,
    `Total Payment: ${inr(totalPayment)}`,
  ].join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  const print = () => {
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) return;
    const tableRows = rows
      .map(
        (row) =>
          `<tr><td>${row.year}</td><td>${inr(row.principal)}</td><td>${inr(row.interest)}</td><td>${inr(row.balance)}</td></tr>`,
      )
      .join("");
    w.document.write(`<!DOCTYPE html><html><head><title>Loan Payment Summary</title><style>
      body{font-family:system-ui,sans-serif;padding:32px;color:#0f172a}
      h1{font-size:22px;margin:0 0 16px}
      .s{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin-bottom:24px;font-size:14px}
      .s b{display:block;font-size:18px}
      table{width:100%;border-collapse:collapse;font-size:13px}
      th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:right}
      th{background:#f1f5f9}td:first-child,th:first-child{text-align:center}
    </style></head><body>
      <h1>Loan Payment Summary</h1>
      <div class="s">
        <div>Loan Amount<b>${inr(a)}</b></div>
        <div>Interest Rate<b>${r}% p.a.</b></div>
        <div>Tenure<b>${y} years</b></div>
        <div>Monthly EMI<b>${inr(emi)}</b></div>
        <div>Total Interest<b>${inr(totalInterest)}</b></div>
        <div>Total Payment<b>${inr(totalPayment)}</b></div>
      </div>
      <table><thead><tr><th>Year</th><th>Principal Paid</th><th>Interest Paid</th><th>Balance Remaining</th></tr></thead>
      <tbody>${tableRows}</tbody></table>
    </body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const visibleRows = showAll ? rows : rows.slice(0, 5);

  const body = (
    <>
        <div className="mt-10 grid gap-6 lg:grid-cols-12">
          {/* Inputs */}
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8 lg:col-span-7">
            <h3 className="text-lg font-bold text-ink">Loan details</h3>
            <div className="mt-6 space-y-7">
              <Field
                label="Loan Amount"
                unit="₹"
                value={amount}
                onChange={setAmount}
                {...LIMITS.amount}
                minLabel="₹1 L"
                maxLabel="₹10 Cr"
              />
              <Field
                label="Interest Rate (% p.a.)"
                unit="%"
                value={rate}
                onChange={setRate}
                {...LIMITS.rate}
                minLabel="1%"
                maxLabel="30%"
              />
              <Field
                label="Loan Tenure (Years)"
                unit="Yr"
                value={years}
                onChange={setYears}
                {...LIMITS.years}
                minLabel="1 Yr"
                maxLabel="40 Yr"
              />
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={copy}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy result"}
              </button>
              <button
                type="button"
                onClick={print}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </div>
          </div>

          {/* Summary */}
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8 lg:col-span-5">
            <h3 className="text-lg font-bold text-ink">Loan Payment Summary</h3>
            <dl className="mt-6 space-y-4">
              <div className="rounded-2xl bg-brand-950 p-5 text-white">
                <dt className="text-xs font-bold uppercase tracking-widest text-slate-300">Monthly EMI Amount</dt>
                <dd className="mt-1 text-4xl font-black text-neon-300">{inr(emi)}<Words n={emi} className="text-slate-200" /></dd>
              </div>
              <div className="rounded-2xl border border-slate-200 p-5">
                <dt className="text-xs font-bold uppercase tracking-widest text-slate-500">Total Payment</dt>
                <dd className="mt-1 text-2xl font-black text-ink">{inr(totalPayment)}<Words n={totalPayment} /></dd>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl bg-brand-50 p-4">
                  <dt className="text-xs font-semibold text-slate-500">Principal Amount</dt>
                  <dd className="mt-1 font-bold text-ink">{inr(a)}<Words n={a} /></dd>
                </div>
                <div className="rounded-2xl bg-amber-50 p-4">
                  <dt className="text-xs font-semibold text-slate-500">Total Interest</dt>
                  <dd className="mt-1 font-bold text-amber-700">{inr(totalInterest)}<Words n={totalInterest} /></dd>
                </div>
              </div>
            </dl>
          </div>
        </div>

        {/* Yearly schedule */}
        {rows.length > 0 && (
          <div className="mt-6 rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8">
            <h3 className="text-lg font-bold text-ink">Yearly Amortization Schedule</h3>
            <p className="mt-1 text-sm text-slate-500">
              This table shows how each EMI gradually shifts from interest payment to principal repayment over the loan tenure.
            </p>
            <Charts principal={a} interest={totalInterest} rows={rows} />
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-400">
                    <th className="py-3 pr-4 font-semibold">Year</th>
                    <th className="py-3 pr-4 text-right font-semibold">Principal paid</th>
                    <th className="py-3 pr-4 text-right font-semibold">Interest paid</th>
                    <th className="py-3 text-right font-semibold">Balance remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.year} className="border-b border-slate-100 last:border-0">
                      <td className="py-3 pr-4 font-semibold text-ink">{row.year}</td>
                      <td className="py-3 pr-4 text-right text-brand-700">{inr(row.principal)}</td>
                      <td className="py-3 pr-4 text-right text-amber-600">{inr(row.interest)}</td>
                      <td className="py-3 text-right font-semibold text-ink">{inr(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAll((s) => !s)}
                className="mt-4 text-sm font-semibold text-brand-700 hover:underline"
              >
                {showAll ? "Show fewer years" : `Show all ${rows.length} years`}
              </button>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          Formula: EMI = P × r × (1 + r)<sup>n</sup> ÷ ((1 + r)<sup>n</sup> − 1), where r is the monthly rate and n
          the number of months. Uses a constant rate on a reducing balance; excludes processing fees, GST and other
          charges.
        </p>
    </>
  );
  if (bare) return body;

  return (
    <section id="emi-calculator" className="scroll-mt-24 border-y border-slate-200/70 bg-gradient-to-b from-brand-50/50 to-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
            <Calculator className="h-3.5 w-3.5" /> Home loan tools
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">Loan Payment Summary</h2>
          <p className="mt-2 text-sm text-slate-500">
            Work out your monthly instalment, total interest and the year-by-year repayment schedule.
          </p>
        </div>

        {body}
      </div>
    </section>
  );
}
