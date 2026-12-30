import MoneyInput from "@/components/MoneyInput";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { BroadcastSocietyField } from "@/components/agent/BroadcastSocietyField";
import { broadcastErrorText } from "@/lib/broadcast";
import { FLAT_SIZES, TXN } from "@/lib/b2b";
import { createBroadcastAction } from "../actions";

type SearchParams = Promise<{ error?: string }>;

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";

export default async function NewBroadcastPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session) redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED" || !agent.primeStatus) redirect("/agent/dashboard");

  const { error } = await searchParams;

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Post a requirement</h1>
      <p className="mt-1 text-sm text-slate-500">
        Need a property, a buyer or a tenant from another partner? Every partner in the radius sees it and gets a
        notification.
      </p>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {broadcastErrorText(error)}
        </p>
      )}

      <form action={createBroadcastAction} className="mt-6 space-y-4">
        <BroadcastSocietyField />

        <div>
          <label className="text-sm font-medium text-slate-700">Flat size</label>
          <select name="flatSize" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Select
            </option>
            {FLAT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">What do you need?</label>
          <select name="txnType" required defaultValue="BUY" className={inputClass}>
            {Object.entries(TXN).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Budget min (₹)</label>
            <MoneyInput type="number" name="budgetMin" min={0} required className={inputClass} />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Budget max (₹)</label>
            <MoneyInput type="number" name="budgetMax" min={0} required className={inputClass} />
          </div>
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Send to partners
        </button>
      </form>
    </div>
  );
}
