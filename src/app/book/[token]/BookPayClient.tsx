"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

declare global {
  interface Window {
    Razorpay?: new (o: Record<string, unknown>) => { open: () => void };
  }
}

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window."));
    document.body.appendChild(s);
  });
}

export function BookPayClient({ token, status, amount, propertyBooked }: { token: string; status: string; amount: number; propertyBooked: boolean }) {
  const router = useRouter();
  const [state, setState] = useState(status);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (state === "PAID") return <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">✅ Payment received. This property is booked for you.</p>;
  if (state !== "PENDING") return <p className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-600">This booking link is no longer active.</p>;
  if (propertyBooked) return <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-700">Sorry, this property has just been booked by someone else.</p>;

  async function pay() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/bookings/${token}/order`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not start the payment.");
      await loadScript();
      const rz = new window.Razorpay!({
        key: d.keyId,
        amount: d.order.amount,
        currency: d.order.currency,
        order_id: d.order.id,
        name: "Property booking",
        prefill: { name: d.buyerName, contact: d.buyerPhone },
        handler: async (res: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await fetch(`/api/bookings/${token}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ razorpayOrderId: res.razorpay_order_id, razorpayPaymentId: res.razorpay_payment_id, razorpaySignature: res.razorpay_signature }),
          });
          if (v.ok) {
            setState("PAID");
            router.refresh(); // the page now shows the property location
          }
          else setMsg((await v.json().catch(() => ({}))).error || "Payment could not be verified.");
          setBusy(false);
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rz.open();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Payment error.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button onClick={pay} disabled={busy} className="w-full rounded-2xl bg-brand-600 py-3 font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {busy ? "Please wait…" : `Pay ₹${amount.toLocaleString("en-IN")} & book`}
      </button>
      {msg && <p className="text-sm text-rose-600">{msg}</p>}
    </div>
  );
}
