import Link from "next/link";
import { Phone, UserCheck } from "lucide-react";
import { changePartnerAction } from "@/app/buyer/actions";
import type { partnerOfBuyer } from "@/lib/buyerInterest";
import { BUYER_CHANGE_REASONS, PARTNER_CHANGE_REASONS } from "@/lib/partnerChange";

/** Stands where the Buzzer would be: a buyer has one partner, who helps with every property, until they change them. */
export function YourPartnerCard({ buzz, className = "" }: { buzz: NonNullable<Awaited<ReturnType<typeof partnerOfBuyer>>>; className?: string }) {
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
          {p.code && (
            <Link href={`/shop/${p.code}?for=all`} className="mt-2 flex h-11 items-center justify-center font-bold underline">
              See all their properties
            </Link>
          )}
          <details className="mt-2">
            <summary className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-emerald-600 px-5 font-bold text-emerald-700 transition hover:bg-emerald-100">
              Change channel partner
            </summary>
            <form action={changePartnerAction} className="mt-3 space-y-1">
              <p>Why do you want another partner? Your current partner will be told the reason.</p>
              {BUYER_CHANGE_REASONS.map((code) => (
                <label key={code} className="flex min-h-11 cursor-pointer items-center gap-2.5">
                  <input type="radio" name="reason" value={code} required className="h-4 w-4 accent-emerald-600" />
                  {PARTNER_CHANGE_REASONS[code]}
                </label>
              ))}
              <button type="submit" className="h-11 w-full cursor-pointer rounded-xl bg-ink px-5 font-bold text-white transition active:scale-[0.98]">
                Confirm and change
              </button>
            </form>
          </details>
        </>
      ) : (
        <p>
          Your buzzer for <b>{buzz.waitingFor}</b> is still open. The partner who accepts it will help you with every property. If nobody accepts within 24 hours, you can ring on another property.
        </p>
      )}
    </div>
  );
}
