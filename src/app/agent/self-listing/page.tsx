import Link from "next/link";
import { redirect } from "next/navigation";
import { Home, Plus } from "lucide-react";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { listSelfListings } from "@/lib/selfListing";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { dateStyle: "medium" });

export default async function SelfListingPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  const rows = await listSelfListings(agent.id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Self Property Sell &amp; Rent Out</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            List any property yourself, for sale or for rent. No owner and no OTP needed: pick a payment plan, pay, and the property is live straight away.
          </p>
        </div>
        {agent.status === "APPROVED" ? (
          <Link href="/agent/self-listing/new" className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> List a property
          </Link>
        ) : (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Your partner profile needs admin approval first.</p>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <Home className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 font-semibold text-slate-700">No self listings yet</p>
          <p className="text-sm text-slate-500">Your own Sell and Rent Out properties appear here.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {rows.map((l) => {
            const paid = l.paymentStatus === "PAID";
            const expired = l.expired;
            return (
              <div key={l.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                  {l.images[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={l.images[0].url} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-900">{l.title}</p>
                  <p className="text-sm text-slate-500">
                    {l.listingType === "SALE" ? "Sell" : "Rent Out"} · {PROPERTY_TYPE_LABELS[l.propertyType] ?? l.propertyType} · {inr(l.price)}
                    {l.listingType === "RENT" ? "/month" : ""} · {[l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", ")}
                  </p>
                  <p className="text-xs text-slate-400">
                    {l.listingPlan === "GOLD" ? "Gold" : "Basic"} plan {inr(l.listingFee)}
                    {paid && l.listingExpiresAt ? ` · live till ${day(l.listingExpiresAt)}` : ""}
                  </p>
                </div>
                {!paid ? (
                  <Link href={`/agent/self-listing/${l.id}/pay`} className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600">
                    Pay {inr(l.listingFee)} to go live
                  </Link>
                ) : expired ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">Expired</span>
                ) : (
                  <Link href={`/listings/${l.slug}`} className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                    Live · View
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
