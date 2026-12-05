"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type L = { id: string; title: string; price: number; listingType: string };

export function BookingCreator({ listings }: { listings: L[] }) {
  const router = useRouter();
  const [listingId, setListingId] = useState(listings[0]?.id ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ url: string; qr: string; amount: number; sent: boolean } | null>(null);
  const picked = listings.find((l) => l.id === listingId);

  async function submit() {
    setBusy(true);
    setErr(null);
    setDone(null);
    const r = await fetch("/api/agent/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentListingId: listingId, buyerName: name, buyerPhone: phone }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "Could not create the booking.");
    setDone({ url: d.url, qr: d.qr, amount: d.amount, sent: d.whatsappSent });
    router.refresh();
  }

  const input = "w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm";
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <h2 className="mb-3 font-bold text-ink">Book a property for a buyer</h2>
      {listings.length === 0 ? (
        <p className="text-sm text-slate-500">You have no free listings to book.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <select className={`${input} sm:col-span-3`} value={listingId} onChange={(e) => setListingId(e.target.value)}>
            {listings.map((l) => <option key={l.id} value={l.id}>{l.title} — ₹{l.price.toLocaleString("en-IN")}{l.listingType === "RENT" ? "/mo" : ""}</option>)}
          </select>
          <input className={input} placeholder="Buyer name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={input} placeholder="Buyer mobile" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
          <button onClick={submit} disabled={busy} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
            {busy ? "Creating…" : `Send booking link${picked ? ` (₹${Math.round(picked.price * 0.1).toLocaleString("en-IN")})` : ""}`}
          </button>
        </div>
      )}
      {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
      {done && (
        <div className="mt-4 flex flex-wrap items-center gap-5 rounded-2xl bg-emerald-50 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={done.qr} alt="Booking QR" className="h-36 w-36 rounded-xl bg-white p-2" />
          <div className="space-y-1 text-sm">
            <p className="font-bold text-emerald-800">Booking link ready — ₹{done.amount.toLocaleString("en-IN")}</p>
            <p className="text-slate-600">{done.sent ? "Sent to the buyer on WhatsApp." : "WhatsApp is not set up: share the link or let the buyer scan the QR."}</p>
            <a href={done.url} className="break-all text-brand-600 underline">{done.url}</a>
          </div>
        </div>
      )}
    </div>
  );
}
