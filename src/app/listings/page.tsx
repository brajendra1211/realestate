import { PageBanner } from "@/components/ui/PageBanner";
import { PropertyCode } from "@/components/PropertyCode";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPublicListings } from "@/lib/listing";
import { getAgreementUrgency } from "@/lib/listingDelist";
import { formatINR } from "@/lib/format";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { getSiteSettings } from "@/lib/site-settings";
import { auth } from "@/auth";
import { PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";

type SearchParams = Promise<{ city?: string; listingType?: string; agentCode?: string }>;

export default async function ListingsPage({ searchParams }: { searchParams: SearchParams }) {
  const { city, listingType, agentCode } = await searchParams;
  if (agentCode) {
    redirect(`/shop/${encodeURIComponent(agentCode.trim())}`);
  }
  const [{ unlockPassAmount }, session] = await Promise.all([getSiteSettings(), auth()]);
  const isPartner = session?.user.role === "AGENT";
  const listings = await getPublicListings({
    city: city || undefined,
    listingType: listingType === "RENT" ? "RENT" : listingType === "SALE" ? "SALE" : undefined,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageBanner
        art="rent"
        eyebrow="Channel partners"
        title="Channel Partner Listings"
        subtitle={
          isPartner
            ? `Pick the property your buyer likes. ₹${PARTNER_UNLOCK_FEE} opens its full address and the number of the partner who has it.`
            : `Free to browse. Pay ₹${unlockPassAmount} once to open the exact address and agent contact of every listing.`
        }
      >
          <Link
            href="/dispatch/new"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Find a nearby agent
          </Link>
          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 19V6l7 4.5V19M4 19h16" />
            </svg>
            Agent leaderboard
          </Link>
      </PageBanner>

      {listings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          <svg viewBox="0 0 24 24" fill="none" className="mx-auto h-10 w-10 text-slate-300">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M4 21h16" />
          </svg>
          <p className="mt-3">No listings yet.</p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => (
            <div
              key={listing.id}
              className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-slate-900/10"
            >
              <a href={`/listings/${listing.slug}`} className="block">
              <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
                {listing.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={listing.images[0].url}
                    alt=""
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-110"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">No photo</div>
                )}
                <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur">
                  🔒 Unlock for ₹{isPartner ? PARTNER_UNLOCK_FEE : unlockPassAmount}
                </span>
                {(() => {
                  const urgency = getAgreementUrgency(listing.agreementExpiryDate, listing.agreementStartDate);
                  if (urgency.tier === "HOT_DEAL") {
                    return (
                      <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white shadow-md animate-pulse">
                        🔥 Hot Deal
                      </span>
                    );
                  }
                  if (urgency.tier === "PRIORITY") {
                    return (
                      <span className="absolute right-3 top-3 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white shadow-md">
                        ⚡ Priority
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <div className="px-4 pt-4">
                <p className="text-lg font-bold text-slate-900">{formatINR(listing.price)}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {listing.bedrooms ? `${listing.bedrooms} BHK · ` : ""}
                  {PROPERTY_TYPE_LABELS[listing.propertyType] ?? listing.propertyType}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                  <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 shrink-0">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 21s-7-6.1-7-11a7 7 0 1114 0c0 4.9-7 11-7 11z" />
                    <circle cx="12" cy="10" r="2.5" strokeWidth={1.75} />
                  </svg>
                  {listing.masterProperty.locality ?? listing.masterProperty.city}
                </p>
              </div>
              </a>
              <PropertyCode code={listing.masterProperty.masterId} className="mx-4 mb-4 mt-2" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
