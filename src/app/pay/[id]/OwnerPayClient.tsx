"use client";
import { useState } from "react";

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

type Plan = { id: string; name: string; price: number; note: string };

export function OwnerPayClient({ requestId, statusToken, status, purpose, plans, defaultPlan }: { requestId: string; statusToken: string; status: string; purpose: string; plans: Plan[]; defaultPlan: string }) {
  const [state, setState] = useState(status);
  const [plan, setPlan] = useState(defaultPlan);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (state === "SUBMITTED") {
    return (
      <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
        ✅ Payment received. {purpose === "SELL" ? "Our team will check the property and list it." : "The property is now live."}
      </p>
    );
  }
  if (state !== "AWAITING_PAYMENT") {
    return <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-700">This property is not ready for payment yet. The partner has to visit and verify it first. Please try again later.</p>;
  }

  const chosen = plans.find((p) => p.id === plan) ?? plans[0];

  async function pay() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/owner/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId, statusToken, plan }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not start the payment.");
      await loadScript();
      const rz = new window.Razorpay!({
        key: d.keyId,
        amount: d.order.amount,
        currency: d.order.currency,
        order_id: d.order.id,
        name: "Listing fee",
        handler: async (res: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await fetch("/api/owner/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ requestId, statusToken, orderId: res.razorpay_order_id, paymentId: res.razorpay_payment_id, signature: res.razorpay_signature }),
          });
          if (v.ok) setState("SUBMITTED");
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
    <div className="space-y-3">
      <p className="text-sm text-slate-600">The property is verified. Choose a plan and pay to list it.</p>
      {plans.map((p) => (
        <label key={p.id} className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3 text-sm ${plan === p.id ? "border-brand-600 bg-brand-50" : "border-slate-200"}`}>
          <span className="flex items-center gap-2">
            <input type="radio" name="plan" checked={plan === p.id} onChange={() => setPlan(p.id)} />
            <span>
              <b>{p.name}</b>
              <span className="block text-xs text-slate-500">{p.note}</span>
            </span>
          </span>
          <b>₹{p.price.toLocaleString("en-IN")}</b>
        </label>
      ))}
      <button onClick={pay} disabled={busy} className="w-full rounded-2xl bg-brand-600 py-3 font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {busy ? "Please wait…" : `Pay ₹${chosen.price.toLocaleString("en-IN")}`}
      </button>
      {msg && <p className="text-sm text-rose-600">{msg}</p>}
    </div>
  );
}
