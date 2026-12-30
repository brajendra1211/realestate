import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { getListingsForAgent } from "@/lib/listing";
import { getAgreementUrgency } from "@/lib/listingDelist";
import { formatINR } from "@/lib/format";
import { PropertyCode } from "@/components/PropertyCode";
import { listingPaymentDue } from "@/lib/selfListing";
import { listingStatus } from "@/lib/statusReason";

const TONE = {
  ok: "bg-green-100 text-green-800",
  wait: "bg-amber-100 text-amber-800",
  bad: "bg-red-100 text-red-800",
};

export default async function AgentListingsPage() {
  const session = await auth();
  if (!session) redirect("/login");

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");

  const listings = await getListingsForAgent(agent.id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Listings</h1>
          <p className="mt-1 text-xs text-slate-500">
            Each listing stays live for the days paid for, then it needs a renewal. The 6-month agreement countdown is shown too.
          </p>
        </div>
        <a
          href="/agent/listings/new"
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          List a Property
        </a>
      </div>

      {listings.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">You haven&apos;t listed any properties yet.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {listings.map((listing) => {
            const urgency = getAgreementUrgency(listing.agreementExpiryDate, listing.agreementStartDate);
            const due = listingPaymentDue(listing);
            const status = listingStatus(listing);

            return (
              <div
                key={listing.id}
                className={`rounded-xl border p-4 transition ${
                  status.tone === "bad"
                    ? "border-red-200 bg-red-50/50"
                    : status.label === "Live" && urgency.tier === "HOT_DEAL"
                      ? "border-red-300 bg-red-50/30"
                      : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1 min-w-[240px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{listing.title}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[status.tone]}`}>{status.label}</span>
                      {status.label === "Live" && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            urgency.tier === "HOT_DEAL"
                              ? "bg-red-100 text-red-800 animate-pulse"
                              : urgency.tier === "PRIORITY"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-green-100 text-green-800"
                          }`}
                        >
                          {urgency.tier === "NORMAL" ? "Agreement" : urgency.badge} ({urgency.daysRemaining}d left)
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-sm text-slate-700">{status.reason}</p>

                    <p className="mt-1 text-xs text-slate-500">
                      {listing.masterProperty.locality ?? listing.masterProperty.city} ·{" "}
                      {formatINR(listing.price)}
                    </p>
                    <PropertyCode code={listing.masterProperty.masterId} className="mt-2" />

                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>{listing.images.length} photo(s)</span>
                      <span>·</span>
                      <span>{listing._count.unlocks} unlock(s)</span>
                    </div>
                  </div>

                  <details className="mt-3 w-full rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    <summary className="cursor-pointer font-semibold text-slate-700">All details of this property</summary>
                    <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                      {[
                        ["Status", status.label],
                        ["Type", `${listing.listingType === "RENT" ? "Rent" : "Sale"} · ${listing.propertyType.replace(/_/g, " ").toLowerCase()}`],
                        ["Price", `${formatINR(listing.price)}${listing.listingType === "RENT" ? "/mo" : ""}`],
                        ["Security deposit", listing.securityDeposit != null ? formatINR(listing.securityDeposit) : null],
                        ["Bedrooms / bathrooms", [listing.bedrooms, listing.bathrooms].every((x) => x == null) ? null : `${listing.bedrooms ?? "—"} / ${listing.bathrooms ?? "—"}`],
                        ["Area", listing.areaSqft ? `${listing.areaSqft} sqft` : null],
                        ["Furnishing", listing.furnishing],
                        ["Floor", listing.floorNumber != null ? `${listing.floorNumber}${listing.totalFloors ? ` of ${listing.totalFloors}` : ""}` : null],
                        ["Society", listing.societyName],
                        ["Exact address", listing.exactAddress],
                        ["Location", [listing.masterProperty.locality, listing.masterProperty.city].filter(Boolean).join(", ")],
                        ["Amenities", listing.amenities],
                        ["Expires", listing.listingExpiresAt?.toLocaleDateString("en-IN") ?? null],
                        ["Owner", listing.listingRequest ? `${listing.listingRequest.ownerName} · ${listing.listingRequest.ownerPhone}` : null],
                        ["Verified on site", listing.listingRequest?.status === "SUBMITTED" ? "Yes, with the owner's OTP" : listing.listingRequest ? listing.listingRequest.status : null],
                        ["Owner paid", listing.listingRequest ? `${formatINR(listing.listingRequest.amount)}${listing.listingRequest.paidAt ? " paid" : " not paid"}` : null],
                      ]
                        .filter(([, v]) => v)
                        .map(([k, v]) => (
                          <div key={k as string} className="flex gap-2">
                            <dt className="w-32 shrink-0 text-slate-400">{k}</dt>
                            <dd className="font-medium text-slate-700">{v}</dd>
                          </div>
                        ))}
                    </dl>
                    {listing.description && <p className="mt-3 whitespace-pre-line text-slate-600">{listing.description}</p>}
                  </details>

                  <div className="flex items-center gap-2">
                    <a
                      href={`/listings/${listing.slug}`}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      View
                    </a>

                    {due && (
                      <a
                        href={`/agent/self-listing/${listing.id}/pay`}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                      >
                        {due === "RENEWAL" ? "Pay & renew" : "Pay to go live"}
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
