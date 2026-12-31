"use client";

import { useEffect, useState } from "react";
import { Calculator, Landmark, Ruler, Scan } from "lucide-react";
import { EmiCalculator } from "./EmiCalculator";
import { StampDutyCalculator } from "./StampDutyCalculator";
import { LandUnitCalculator } from "./LandUnitCalculator";
import { CarpetAreaCalculator } from "./CarpetAreaCalculator";

const TABS = [
  { id: "emi-calculator", label: "Loan Payment Summary", icon: Calculator, sub: "Monthly instalment, total interest and the yearly schedule." },
  { id: "stamp-duty-calculator", label: "Stamp Duty", icon: Landmark, sub: "Stamp duty, registration fee and total buying cost in your state." },
  { id: "land-unit-converter", label: "Property Value Calculator", icon: Ruler, sub: "Gaj, Bigha, Guntha, Kanal, Acre and more, with the total land price." },
  { id: "carpet-area-calculator", label: "Carpet Area & Loading", icon: Scan, sub: "RERA carpet vs super built-up area, loading % and the true cost per usable sq ft." },
] as const;

type TabId = (typeof TABS)[number]["id"];

/**
 * The home page's property calculators under one small tab bar. A link to #emi-calculator,
 * #stamp-duty-calculator or #land-unit-converter opens that tab.
 */
export function CalculatorTabs() {
  const [active, setActive] = useState<TabId>("emi-calculator");

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      const tab = TABS.find((t) => t.id === id);
      if (tab) {
        setActive(tab.id);
        document.getElementById("calculators")?.scrollIntoView({ behavior: "smooth" });
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const current = TABS.find((t) => t.id === active) ?? TABS[0];

  return (
    <section id="calculators" className="scroll-mt-24 border-y border-slate-200/70 bg-gradient-to-b from-brand-50/50 to-white py-20">
      {/* Old links point at the individual calculators: keep those ids as anchors. */}
      {TABS.map((t) => (
        <span key={t.id} id={t.id} className="block scroll-mt-24" aria-hidden />
      ))}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
            <Calculator className="h-3.5 w-3.5" /> Property tools
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">Property Calculators</h2>
        </div>

        <div className="mt-6 flex justify-center">
          <div role="tablist" aria-label="Calculators" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-slate-200 bg-white p-1 shadow-soft">
            {TABS.map((t) => {
              const on = t.id === active;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="calculator-panel"
                  onClick={() => {
                    setActive(t.id);
                    history.replaceState(null, "", `#${t.id}`);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    on ? "bg-brand-600 text-white shadow" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-3 text-center text-sm text-slate-500">{current.sub}</p>

        <div id="calculator-panel" role="tabpanel" className="-mt-4">
          {active === "emi-calculator" && <EmiCalculator bare />}
          {active === "stamp-duty-calculator" && <StampDutyCalculator bare />}
          {active === "land-unit-converter" && <LandUnitCalculator bare />}
          {active === "carpet-area-calculator" && <CarpetAreaCalculator />}
        </div>
      </div>
    </section>
  );
}
