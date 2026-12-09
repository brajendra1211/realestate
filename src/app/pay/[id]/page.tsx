import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { OwnerPayClient } from "./OwnerPayClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pay listing fee", robots: { index: false } };

// A payment page the owner can share: whoever has the link can pay the listing fee once the partner has verified
// the property. It shows only the area, never the owner's name or number.
export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params;
  const { k } = await searchParams;
  const r = await prisma.listingRequest.findUnique({
    where: { id },
    select: { statusToken: true, status: true, purpose: true, plan: true, city: true, locality: true, propertyType: true },
  });
  if (!r || !k || r.statusToken !== k) notFound();
  const s = await getSiteSettings();
  const plans = [
    { id: "BASIC", name: "Basic", price: s.basicListingFee, note: "Listed for 30 days" },
    { id: "GOLD", name: "Pro", price: s.goldListingFee, note: "Listed for 3 months" },
  ];
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Listing fee</p>
        <h1 className="text-xl font-bold text-ink">{r.purpose === "SELL" ? "Sell" : "Rent out"} a property</h1>
        <p className="text-sm text-slate-500">{[r.locality, r.city].filter(Boolean).join(", ")}</p>
        <OwnerPayClient requestId={id} statusToken={k} status={r.status} purpose={r.purpose} plans={plans} defaultPlan={r.plan === "GOLD" ? "GOLD" : "BASIC"} />
      </div>
    </main>
  );
}
