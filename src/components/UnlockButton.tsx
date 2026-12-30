"use client";

import { useState } from "react";
import { createUnlockOrderAction, verifyUnlockPaymentAction } from "@/app/listings/[slug]/actions";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn't load payment checkout."));
    document.body.appendChild(script);
  });
}

// Always rendered: unlocking requires a verified Razorpay payment (there is no
// free/simulated unlock).
export function UnlockButton({
  agentListingId,
  slug,
  amount = 100,
  shopCode,
}: {
  agentListingId: string;
  slug: string;
  amount?: number;
  /** The partner whose QR code led the buyer here: the same payment then goes through their shop. */
  shopCode?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function shopUnlock(step: "order" | "verify", body = {}) {
    const res = await fetch(`/api/agent/shop/${encodeURIComponent(shopCode!)}/unlock/${step}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }

  async function handleClick() {
    setLoading(true);
    setError(null);

    try {
      const result = shopCode ? await shopUnlock("order") : await createUnlockOrderAction(agentListingId, slug);

      if (result.alreadyUnlocked) {
        window.location.href = `/listings/${slug}?unlocked=1`;
        return;
      }
      if (!result.order || !result.keyId) {
        throw new Error(("error" in result && result.error) || "Payment isn't available right now. Please try again shortly.");
      }

      await loadCheckoutScript();
      const order = result.order;
      const keyId = result.keyId;

      const razorpay = new window.Razorpay!({
        key: keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.id,
        name: "Pronesto",
        description: "Unlock property contact & address",
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const paid = {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            };
            await (shopCode ? shopUnlock("verify", paid) : verifyUnlockPaymentAction({ agentListingId, slug, ...paid }));
            window.location.href = `/listings/${slug}?unlocked=1`;
          } catch {
            setError("Payment succeeded but unlock failed to confirm — contact support.");
            setLoading(false);
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      });
      razorpay.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="h-12 w-full cursor-pointer rounded-2xl bg-brand-600 px-5 text-[15px] font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Opening payment…" : `Pay ₹${amount} & Unlock`}
      </button>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
