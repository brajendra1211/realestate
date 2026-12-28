"use client";

import { useState } from "react";
import { confirmSelfListingPaymentAction, createSelfListingOrderAction } from "@/app/agent/self-listing/actions";

type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };

function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Payment checkout did not load.")));
    s.onerror = () => reject(new Error("Payment checkout did not load."));
    document.body.appendChild(s);
  });
}

export function SelfListingPayClient({ listingId, title, price, note }: { listingId: string; title: string; price: number; note: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveSlug, setLiveSlug] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const r = await createSelfListingOrderAction(listingId);
      if (!r.ok) throw new Error(r.error);
      const Razorpay = await loadCheckout();
      new Razorpay({
        key: r.data.keyId,
        amount: r.data.order.amount,
        currency: r.data.order.currency,
        order_id: r.data.order.id,
        name: "Pronesto",
        description: `Listing fee: ${title}`,
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const c = await confirmSelfListingPaymentAction(listingId, {
            razorpayOrderId: resp.razorpay_order_id,
            razorpayPaymentId: resp.razorpay_payment_id,
            razorpaySignature: resp.razorpay_signature,
          });
          if (c.ok) setLiveSlug(c.data.slug);
          else setError(`${c.error} If money was taken, it will go live automatically within a few minutes, or contact support.`);
          setBusy(false);
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  if (liveSlug) {
    return (
      <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-lg font-bold text-emerald-800">Your property is live!</p>
        <div className="mt-4 flex justify-center gap-3">
          <a href={`/listings/${liveSlug}`} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">View listing</a>
          <a href="/agent/self-listing" className="rounded-xl border border-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-800">My self listings</a>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">{title}</p>
      <div className="rounded-2xl border border-blue-500 bg-blue-50 p-4">
        <span className="block font-bold text-slate-900">Listing fee</span>
        <span className="block text-2xl font-extrabold text-slate-900">₹{price.toLocaleString("en-IN")}</span>
        <span className="block text-xs text-slate-500">{note}</span>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {busy ? "Please wait…" : `Pay ₹${price.toLocaleString("en-IN")} and go live`}
      </button>
    </div>
  );
}
