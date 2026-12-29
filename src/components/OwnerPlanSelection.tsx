import { OwnerPlanPayButton } from "@/components/OwnerPlanPayButton";

const FEATURES = ["1 verified property listing", "Live for 30 days", "Verified Direct Owner badge", "Direct customer calls and enquiries"];

export function OwnerPlanSelection({ planId, fee }: { planId: string; fee: number }) {
  const price = `₹${fee.toLocaleString("en-IN")}`;
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <h2 className="text-2xl font-black tracking-tight text-slate-900">Pay to list your property</h2>
      <p className="mt-1.5 max-w-xl text-sm text-slate-600">One plan for every property. Pay once and your property stays listed for 30 days.</p>
      <div className="mt-6 max-w-md rounded-2xl border-2 border-slate-200 bg-slate-50/50 p-6">
        <p className="flex items-baseline gap-1">
          <span className="text-3xl font-black text-slate-900">{price}</span>
          <span className="text-sm font-semibold text-slate-500">per property / 30 days</span>
        </p>
        <ul className="mt-5 space-y-3 text-sm text-slate-700">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">✓</span>
              {f}
            </li>
          ))}
        </ul>
        <div className="mt-6">
          <OwnerPlanPayButton
            planId={planId}
            label={`Pay ${price}`}
            redirectTo="/dashboard/properties/new?planActivated=1"
            className="w-full cursor-pointer rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          />
        </div>
      </div>
    </div>
  );
}
