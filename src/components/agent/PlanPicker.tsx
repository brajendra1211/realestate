"use client";

export type PickerPlan = {
  id: string;
  name: string;
  price: number;
  durationDays: number;
};

const PERKS = ["Unlimited property listings", "Channel Partner Code, shop page and QR", "Direct buyer leads and buzzer alerts"];

/** The membership plan (one today; a second one added by the admin would show as another card to pick). */
export function PlanPicker({ plans, value, onChange }: { plans: PickerPlan[]; value: string; onChange: (planId: string) => void }) {
  return (
    <div className="grid gap-3">
      {plans.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onChange(p.id)}
          aria-pressed={p.id === value}
          className={`rounded-2xl border-2 p-4 text-left transition ${
            p.id === value ? "border-brand-600 bg-brand-50 shadow-sm" : "border-slate-200 bg-white hover:border-brand-300"
          }`}
        >
          <span className="font-display text-lg font-semibold text-ink">{p.name}</span>
          <p className="mt-1 text-sm text-slate-500">
            <span className="text-3xl font-bold text-brand-700">₹{p.price.toLocaleString("en-IN")}</span>{" "}
            {p.durationDays === 30 ? "per month" : `for ${p.durationDays} days`}
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
            {PERKS.map((perk) => (
              <li key={perk} className="flex gap-2">
                <span className="text-emerald-600">✓</span>
                {perk}
              </li>
            ))}
          </ul>
        </button>
      ))}
    </div>
  );
}
