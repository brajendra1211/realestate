"use client";

import { useState, type ReactNode } from "react";
import { Copy, Check, Printer, RotateCcw } from "lucide-react";
import { amountInWords } from "@/lib/amountInWords";
import { calculateConstruction } from "@/lib/carpetArea";
import MoneyInput from "./MoneyInput";

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const box = "w-full rounded-xl border border-slate-200 px-3 py-2 text-right text-sm font-semibold focus:border-blue-500 focus:outline-none";
const card = "rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8";

/** The third "Input Mode" of the carpet area calculator. */
export function ConstructionCost({ modeSelect }: { modeSelect: ReactNode }) {
  const [land, setLand] = useState(0);
  const [area, setArea] = useState(1200);
  const [floors, setFloors] = useState(1);
  const [rate, setRate] = useState(1850);
  const [copied, setCopied] = useState(false);
  const r = calculateConstruction(area, floors, rate);
  const total = Math.max(0, land) + r.total;

  const rows: [string, string][] = [
    ["Land price", inr(Math.max(0, land))],
    ["Construction cost", inr(r.total)],
    ["Civil Work Structure (65%)", inr(r.civil)],
    ["Finishing Work (35%)", inr(r.finishing)],
    ["Material Cost (~62%)", inr(r.material)],
    ["Labour & Supervision (~33%)", inr(r.labour)],
    ["Architect, Approvals & Design (~5%)", inr(r.design)],
  ];
  const formula = `Construction: ${area.toLocaleString("en-IN")} sq.ft × ${floors} floor = ${r.area.toLocaleString("en-IN")} sq.ft @ ${inr(rate)}/sq.ft`;
  const text = ["Land and Building Construction Cost", formula, `Total: ${inr(total)}`, ...rows.map(([k, x]) => `${k}: ${x}`)];

  const copy = async () => {
    await navigator.clipboard.writeText(text.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const print = () => {
    const w = window.open("", "_blank", "width=800,height=700");
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>Land and Building Construction Cost</title></head><body style="font-family:sans-serif;padding:24px">${text.map((t) => `<p>${t.replace(/&/g, "&amp;")}</p>`).join("")}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const action = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100";

  return (
    <div className="mt-10 grid items-start gap-6 lg:grid-cols-12">
      <div className={`${card} space-y-5 lg:col-span-5`}>
        <h3 className="text-lg font-bold text-ink">Property &amp; Quality Inputs</h3>
        {modeSelect}
        <label className="block text-sm font-medium text-slate-600">
          Land price (₹) <span className="font-normal text-slate-400">(optional)</span>
          <MoneyInput type="number" min={0} step="any" placeholder="e.g. 5000000" className={`${box} mt-1.5`} value={land || ""} onChange={(e) => setLand(Number(e.target.value))} />
        </label>
        <div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">Built-Up Area (per floor, sq.ft)</span>
            <div className="w-28">
              <input type="number" min={0} step="any" aria-label="Built-up area per floor" className={box} value={area || ""} onChange={(e) => setArea(Number(e.target.value))} />
            </div>
          </div>
          <input type="range" min={200} max={10000} step={50} aria-label="Built-up area slider" className="mt-2 w-full accent-blue-600" value={area} onChange={(e) => setArea(Number(e.target.value))} />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm font-medium text-slate-600">
          Construction cost per sq.ft (₹)
          <span className="w-28">
            <input type="number" min={0} step="any" className={box} value={rate || ""} onChange={(e) => setRate(Number(e.target.value))} />
          </span>
        </label>
        <label className="flex items-center justify-between gap-3 text-sm font-medium text-slate-600">
          Total Floors to Build (1 = Ground, 2 = G+1)
          <span className="w-28">
            <input type="number" min={1} className={box} value={floors || ""} onChange={(e) => setFloors(Math.max(0, Math.floor(Number(e.target.value))))} />
          </span>
        </label>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-[28px] bg-blue-600 p-6 text-white shadow-soft sm:p-8">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-100">Total estimated land and construction cost</p>
          <p className="mt-1 text-xs text-blue-100">{formula}</p>
          <p className="mt-2 text-4xl font-black">{inr(total)}</p>
          <p className="text-xs text-blue-100">{amountInWords(total)}</p>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/20 pt-4">
            {rows.slice(0, 4).map(([k, x]) => (
              <div key={k}>
                <p className="text-xs text-blue-100">{k}</p>
                <p className="text-xl font-black">{x}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <button type="button" onClick={() => { setLand(0); setArea(1200); setFloors(1); setRate(1850); }} className={action}>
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
        <div className={card}>
          <h4 className="font-bold text-ink">Material &amp; Labour Split</h4>
          <dl className="mt-3 space-y-2 text-sm">
            {rows.slice(4).map(([k, x]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-100 pb-2 last:border-0">
                <dt className="text-slate-600">{k}</dt>
                <dd className="font-bold text-ink">{x}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}
