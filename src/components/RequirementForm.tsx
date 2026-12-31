"use client";

import { useRef, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import MoneyInput from "@/components/MoneyInput";
import { Field, inputCls, SmartInput } from "@/components/forms/FormKit";
import { PlaceInput, PlacePoint } from "@/components/forms/PlaceInput";
import { formatINR, PROPERTY_TYPE_SECTIONS } from "@/lib/format";
import { showsField, specFor } from "@/lib/propertyTypeSpec";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("The payment page could not load. Please try again."));
    document.body.appendChild(script);
  });
}

type Purpose = "RENT" | "BUY";
type Paid = { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string };

const TIMELINE: Record<Purpose, [string, string][]> = {
  RENT: [["IMMEDIATE", "Immediately"], ["15_DAYS", "Within 15 days"], ["1_MONTH", "Within 1 month"], ["EXPLORING", "Just exploring"]],
  BUY: [["IMMEDIATE", "Immediately"], ["1_MONTH", "Within 1 month"], ["3_MONTHS", "1 to 3 months"], ["6_MONTHS", "3 to 6 months"], ["EXPLORING", "Just exploring"]],
};

function Choice({ name, label, options, empty = "Not decided" }: { name: string; label: string; options: [string, string][]; empty?: string }) {
  return (
    <Field label={label}>
      <select name={name} defaultValue="" className={inputCls}>
        <option value="">{empty}</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** "Post my requirement" on the website: the same answers, fee and server steps as in the app. */
export function RequirementForm({ fee, name, needsPhone, initial }: { fee: number; name: string; needsPhone: boolean; initial: Purpose }) {
  const router = useRouter();
  const [purpose, setPurpose] = useState<Purpose>(initial);
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Paid but not saved yet (the network dropped): sending again must not charge twice.
  const [paid, setPaid] = useState<{ ids: Paid; purpose: Purpose } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const rent = purpose === "RENT";
  const home = type !== "" && showsField(specFor(type), "bedrooms");

  async function send(body: Record<string, unknown>, to: Purpose) {
    const res = await fetch(`/api/dispatch/${to === "RENT" ? "rent" : "buy"}-requirement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, pay: true }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
    return data;
  }

  function read() {
    const v = Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
    const [min, max] = [Number(v.budgetMin) || null, Number(v.budgetMax) || null];
    const range = min && max ? `${formatINR(min)} - ${formatINR(max)}` : min ? `Above ${formatINR(min)}` : max ? `Up to ${formatINR(max)}` : "";
    return {
      min,
      max,
      body: {
        ...v,
        budgetMin: min,
        budgetMax: max,
        budgetLabel: range && rent ? `${range}/month` : range,
        // The Rent route reads the type's own answers from here.
        fields: { bedrooms: v.bhk, furnishing: v.furnishing },
      },
    };
  }

  async function save(body: Record<string, unknown>, ids: Paid) {
    try {
      await send({ ...body, ...ids }, purpose);
      setPaid(null);
      setDone(true);
      router.refresh();
    } catch (e) {
      setPaid({ ids, purpose });
      setError(`Your payment is done, but the requirement is not saved yet. Press the button again, you will not be charged. (${e instanceof Error ? e.message : "No connection"})`);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { min, max, body } = read();
    if (min && max && min > max) return setError("The lowest budget cannot be more than the highest one.");
    setBusy(true);
    setError(null);
    if (paid) return save(body, paid.ids);
    try {
      const { order, keyId } = await send(body, purpose);
      if (!order || !keyId) throw new Error("Payment is not available right now. Please try again shortly.");
      await loadCheckout();
      new window.Razorpay!({
        key: keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.id,
        name: "Pronesto",
        description: rent ? "Rent requirement" : "Buy requirement",
        handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
          save(body, { razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature }),
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-soft" role="status">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        <h2 className="mt-4 font-display text-2xl font-semibold text-ink">Requirement registered</h2>
        <p className="mt-2 text-sm text-slate-600">
          {rent ? "A verified partner near the area will call you." : "Our team or a verified partner near the area will call you within 24 to 48 hours."} You can follow it below.
        </p>
        <button type="button" onClick={() => setDone(false)} className="mt-5 cursor-pointer rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-bold text-ink hover:border-brand-600">
          Post another requirement
        </button>
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-5 text-left shadow-soft sm:p-7">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="I want to">
        {([["RENT", "Take on rent"], ["BUY", "Buy"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={purpose === key}
            disabled={busy || paid !== null}
            onClick={() => setPurpose(key)}
            className={`h-11 cursor-pointer rounded-xl text-sm font-bold transition disabled:cursor-not-allowed ${purpose === key ? "bg-ink text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand-600"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" required>
          <input name="name" required maxLength={80} defaultValue={name} className={inputCls} />
        </Field>
        {needsPhone && (
          <Field label="Mobile number" required>
            <SmartInput kind="mobile" name="phone" required />
          </Field>
        )}
        <Field label="Area / sector / locality" required>
          <PlaceInput name="locality" required placeholder="e.g. Sector 62" className={inputCls} />
        </Field>
        <PlacePoint />
        <Field label="City" required>
          <input name="city" required maxLength={80} className={inputCls} />
        </Field>
        <Field label="Society / project">
          <PlaceInput name="society" placeholder="If you have one in mind" className={inputCls} />
        </Field>
        <Field label="Property type" required>
          <select name="propertyType" required value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
            <option value="">Choose</option>
            {PROPERTY_TYPE_SECTIONS.map((s) => (
              <optgroup key={s.label} label={s.label}>
                {s.types.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        {home && (
          <>
            <Choice name="bhk" label="BHK" empty="Any BHK" options={[1, 2, 3, 4, 5, 6].map((n) => [String(n), `${n}${n === 6 ? "+" : ""} BHK`])} />
            <Choice name="furnishing" label="Furnishing" empty="Any" options={[["FURNISHED", "Furnished"], ["SEMI_FURNISHED", "Semi-furnished"], ["UNFURNISHED", "Unfurnished"]]} />
          </>
        )}
        <Field label={rent ? "Lowest rent per month (₹)" : "Lowest budget (₹)"}>
          <MoneyInput name="budgetMin" type="number" min={0} className={inputCls} />
        </Field>
        <Field label={rent ? "Highest rent per month (₹)" : "Highest budget (₹)"} required>
          <MoneyInput name="budgetMax" type="number" min={1} required className={inputCls} />
        </Field>
        {!rent && (
          <>
            <Field label="Size wanted">
              <input name="size" maxLength={60} placeholder="e.g. 1200 sq ft or 200 gaj" className={inputCls} />
            </Field>
            <Choice name="buyingFor" label="Buying for" options={[["SELF_USE", "Self use"], ["INVESTMENT", "Investment"]]} />
            <Choice name="loan" label="Home loan" options={[["YES", "Yes"], ["NO", "No"]]} />
            <Choice name="parking" label="Parking" options={[["YES", "Needed"], ["NO", "Not needed"]]} />
          </>
        )}
        <Choice key={purpose} name="timeline" label={rent ? "When do you want to move in" : "When do you want to buy"} options={TIMELINE[purpose]} />
        <Choice name="contactTime" label="Best time to call you" empty="Anytime" options={[["MORNING", "Morning"], ["AFTERNOON", "Afternoon"], ["EVENING", "Evening"]]} />
        <Field label="Anything else you need" wide>
          <textarea name="notes" rows={3} maxLength={1000} placeholder="Floor, facing, near a school..." className={inputCls} />
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full cursor-pointer rounded-xl bg-brand-600 px-6 text-sm font-bold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Please wait…" : paid ? "Save my requirement" : `Pay ₹${fee} and post`}
      </button>
      <p className="text-center text-xs text-slate-500">Every requirement is paid separately.</p>
    </form>
  );
}
