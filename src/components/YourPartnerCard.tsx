import { Phone, UserCheck } from "lucide-react";
import type { buzzElsewhere } from "@/lib/buyerInterest";

/** Stands where the Buzzer would be: a buyer has one partner, who also helps with every other property. */
export function YourPartnerCard({ buzz, className = "" }: { buzz: NonNullable<Awaited<ReturnType<typeof buzzElsewhere>>>; className?: string }) {
  const p = buzz.partner;
  return (
    <div className={`rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 ${className}`}>
      {p ? (
        <>
          <p className="flex items-center gap-2 font-bold">
            <UserCheck className="h-5 w-5 shrink-0" /> Your partner: {p.name}{p.code && ` (${p.code})`}
          </p>
          <p className="mt-1">Tell them which property you like. They will arrange the visit for every property.</p>
          {p.phone && (
            <a href={`tel:${p.phone}`} className="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 font-bold text-white transition hover:bg-emerald-700">
              <Phone className="h-4 w-4" /> Call {p.phone}
            </a>
          )}
        </>
      ) : (
        <p>
          Your buzzer for <b>{buzz.waitingFor}</b> is still open. The partner who accepts it will help you with every property. If nobody accepts within 24 hours, you can ring on another property.
        </p>
      )}
    </div>
  );
}
