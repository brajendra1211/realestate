"use client";
import { useState } from "react";

/** The buyer tells the partner who is coming and when: city, email, a convenient visit time, and (optionally) where they are. */
export function BuyerDetailsForm({
  token,
  initial,
}: {
  token: string;
  initial: { city: string; email: string; visit: string; hasLocation: boolean };
}) {
  const [city, setCity] = useState(initial.city);
  const [email, setEmail] = useState(initial.email);
  const [visit, setVisit] = useState(initial.visit);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function shareLocation() {
    if (!navigator.geolocation) return setMsg({ ok: false, text: "Your browser cannot share the location." });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ latitude: p.coords.latitude, longitude: p.coords.longitude });
        setMsg({ ok: true, text: "Location added. Tap Save to send it to the partner." });
      },
      () => setMsg({ ok: false, text: "Could not get the location. Please allow location access." }),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await fetch(`/api/bookings/${token}/details`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ city, email, visit, ...(coords ?? {}) }),
    });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? { ok: true, text: "Saved. The partner can now see these details." } : { ok: false, text: d.error || "Could not save." });
    setBusy(false);
  }

  const input = "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm";
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
      <p className="text-sm font-semibold text-ink">Tell the partner about you</p>
      <input className={input} placeholder="Your city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} />
      <input className={input} placeholder="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} />
      <input className={input} placeholder="When can you visit? e.g. Sunday 11 am" value={visit} onChange={(e) => setVisit(e.target.value)} maxLength={120} />
      <button type="button" onClick={shareLocation} className="w-full rounded-xl border border-slate-300 py-2 text-sm font-medium text-slate-700">
        {coords || initial.hasLocation ? "📍 Location added (tap to update)" : "📍 Share my current location"}
      </button>
      <button type="button" onClick={save} disabled={busy} className="w-full rounded-xl bg-slate-800 py-2 text-sm font-bold text-white disabled:opacity-60">
        {busy ? "Saving…" : "Save"}
      </button>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
    </div>
  );
}
