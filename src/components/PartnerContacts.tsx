import { MessageCircle, Phone } from "lucide-react";
import type { ListingPartnerInfo } from "@/lib/buyerInterest";

/** The partners of a property. Only its first partner has a number; the others are shown by name and code. */
export function PartnerContacts({ partners, title, forPartner }: { partners: ListingPartnerInfo[]; title: string; forPartner: boolean }) {
  const message = encodeURIComponent(forPartner ? `Hello, I am also a channel partner. I have a buyer for your property "${title}".` : `Hello, I am interested in your property "${title}".`);
  const button = "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 font-bold text-white transition";
  return (
    <ul className="mt-3 space-y-3">
      {partners.map((p) => (
        <li key={p.userId} className="rounded-2xl border border-slate-200 p-3 text-sm">
          <p className="text-xs text-slate-500">{p.role === "LISTING" ? "Listed by partner" : p.phone ? "Channel partner" : "Also working on this property"}</p>
          <p className="font-bold text-ink">{p.name}{p.code && ` (${p.code})`}</p>
          {p.shopName && <p className="text-slate-600">{p.shopName}</p>}
          {p.phone && (
            <>
              <p className="font-semibold text-slate-700">{p.phone}</p>
              <div className="mt-2 flex gap-2">
                <a href={`tel:${p.phone}`} className={`${button} bg-brand-600 hover:bg-brand-700`}>
                  <Phone className="h-4 w-4" /> Call
                </a>
                <a href={`https://wa.me/91${p.phone.replace(/\D/g, "").slice(-10)}?text=${message}`} target="_blank" rel="noopener noreferrer" className={`${button} bg-emerald-600 hover:bg-emerald-700`}>
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
