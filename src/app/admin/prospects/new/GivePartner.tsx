"use client";

import { useState, useTransition } from "react";
import { MapPin, MessageCircle, PhoneCall, UserPlus } from "lucide-react";
import { btnGhost, btnPrimary, EmptyState, inputCls, Notice, Pill } from "@/components/admin/ui";
import type { NearPartner } from "@/lib/prospects";
import { givePartnerAction } from "../actions";

const whatsApp = (phone: string, text: string) => `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;

/** `partners` is null when the location could not be found on the map. */
export function GivePartner({ place, partners, siteName, joinLink }: { place: string; partners: NearPartner[] | null; siteName: string; joinLink: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [given, setGiven] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!partners) return <Notice tone="red">This location was not found on the map. Choose one from the suggestions, or type the area with its city.</Notice>;
  if (partners.length === 0) {
    return <EmptyState icon={MapPin} title="No active Channel Partner within 100 km" text={`Send the person this link, so that they can register on their own: ${joinLink}`} />;
  }

  function give(p: NearPartner) {
    if (name.trim().length < 2 || phone.replace(/\D/g, "").length < 10) return setError("First write the new person's name and mobile number.");
    if (!confirm(`Give ${name.trim()} to ${p.name}?`)) return;
    setError(null);
    start(async () => {
      const r = await givePartnerAction({ agentId: p.id, name, phone, place });
      if (r.error) setError(r.error);
      else setGiven(p.id);
    });
  }

  const who = name.trim() ? `${name.trim()}${phone.trim() ? ` (${phone.trim()})` : ""}` : "Ek naye vyakti";
  const giver = partners.find((p) => p.id === given);
  return (
    <>
      <div className="grid gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft sm:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-500">
          New person&apos;s name
          <input value={name} onChange={(e) => (setName(e.target.value), setGiven(null))} maxLength={80} className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-xs font-semibold text-slate-500">
          Mobile number
          <input value={phone} onChange={(e) => (setPhone(e.target.value), setGiven(null))} inputMode="tel" maxLength={16} className={`${inputCls} mt-1`} />
        </label>
      </div>

      <div role="status">
        {error && <Notice tone="red">{error}</Notice>}
        {giver && (
          <Notice tone="green">
            {name.trim()} is given to {giver.name}. It is in their Leads &amp; Invites with a notification, and they become the referrer when this number joins.
          </Notice>
        )}
      </div>

      <ul className="space-y-3">
        {partners.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-lg font-bold text-ink">
                {p.name} <Pill tone="blue">{p.distanceKm} km away</Pill>
              </p>
              <p className="text-sm font-semibold text-slate-700">{[p.code, p.phone].filter(Boolean).join(" · ")}</p>
              <p className="text-sm text-slate-500">{[p.shop, p.address].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.phone && (
                <>
                  <a href={`tel:${p.phone}`} className={btnGhost}>
                    <PhoneCall className="h-4 w-4" /> Call
                  </a>
                  <a
                    href={whatsApp(p.phone, `Namaste ${p.name}, ${who} ko ${siteName} ka Channel Partner banna hai. Location: ${place}. Kripya inse baat karke apne reference se register karwa dijiye: ${p.joinLink}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={btnGhost}
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                </>
              )}
              {given === p.id ? (
                <Pill tone="green">Given</Pill>
              ) : (
                <button type="button" disabled={pending || given !== null} onClick={() => give(p)} className={`${btnPrimary} disabled:opacity-50`}>
                  <UserPlus className="h-4 w-4" /> Give to this partner
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
