import { AutoRefresh } from "@/components/AutoRefresh";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getListingBySlug } from "@/lib/listing";
import { canViewListing } from "@/lib/access";
import { getAgreementUrgency } from "@/lib/listingDelist";
import { getUnlockForBuyer } from "@/lib/unlock";
import { isBookedAwayFrom } from "@/lib/booking";
import { canSeeFullListing } from "@/lib/access";
import { getSiteSettings } from "@/lib/site-settings";
import { recordListingView } from "@/lib/listingViews";
import { getAgentListingRingsRemainingToday } from "@/lib/agentListingRing";
import { buildSpecRows } from "@/lib/propertyTypeSpec";
import { fillNearbyForAgentListing, parseNearbyNote } from "@/lib/amenityLookup";
import { formatINR, parseVideoUrls, getVideoEmbed, IMAGE_CATEGORY_LABELS, PROPERTY_TYPE_LABELS } from "@/lib/format";
import { UnlockButton } from "@/components/UnlockButton";
import { SwitchAgentButton } from "@/components/SwitchAgentButton";
// import { DirectVisitVerification } from "@/components/DirectVisitVerification";
import { toggleSavedAgentListing, ringAgentListingAction } from "@/app/buyer/actions";
import { toggleCartAction } from "@/app/buyer/cart/actions";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ unlocked?: string }>;

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const { unlocked } = await searchParams;

  const listing = await getListingBySlug(slug);
  if (!listing) notFound();

  const urgency = getAgreementUrgency(listing.agreementExpiryDate, listing.agreementStartDate);

  const session = await auth();
  if (!(await canViewListing(session?.user, listing))) notFound();
  const isBuyer = session?.user.role === "BUYER";
  const [unlock, savedEntry, ringsRemainingToday] = await Promise.all([
    isBuyer ? getUnlockForBuyer(session!.user.id, listing.id) : null,
    isBuyer
      ? prisma.savedAgentListing.findUnique({
          where: { userId_agentListingId: { userId: session!.user.id, agentListingId: listing.id } },
        })
      : null,
    isBuyer && listing.agentId
      ? getAgentListingRingsRemainingToday(session!.user.id, listing.id)
      : 0,
  ]);
  // A buyer waiting on a partner makes this page auto-refresh, so only count first-time looks (no unlock yet).
  if (!unlock) await recordListingView(listing.id, session?.user?.id);
  const hideBooked = await isBookedAwayFrom(listing, session?.user);
  const isUnlocked = !hideBooked && (Boolean(unlock) || (await canSeeFullListing(session?.user, listing.id)));
  // This buyer's buzzer on the property: it starts when the number is verified, before any payment.
  const interest = isBuyer
    ? await prisma.buyerInterest.findFirst({
        where: { buyerId: session!.user.id, agentListingId: listing.id },
        orderBy: { createdAt: "desc" },
        include: { acceptances: { include: { agent: { select: { agentCode: true, user: { select: { name: true, phone: true } } } } }, orderBy: { acceptedAt: "asc" } } },
      })
    : null;
  const isSaved = Boolean(savedEntry);
  const inCart = isBuyer
    ? Boolean(await prisma.cartItem.findFirst({ where: { userId: session!.user.id, agentListingId: listing.id } }))
    : false;

  let activeAgent = listing.agent;
  if (unlock?.assignedAgentId && unlock.assignedAgentId !== listing.agentId) {
    activeAgent = await prisma.agentProfile.findUnique({
      where: { id: unlock.assignedAgentId },
      include: { user: true },
    });
  }

  const specRows = buildSpecRows(listing.propertyType, listing);
  const nearbyRows = parseNearbyNote(listing.nearbyAmenities);
  // Older listings (or a lookup that failed earlier) get their nearby places the first time somebody opens them.
  if (!listing.nearbyAmenities) void fillNearbyForAgentListing(listing.id, listing.masterProperty.latitude, listing.masterProperty.longitude);
  const amenities = listing.amenities
    ? listing.amenities.split(",").map((a) => a.trim()).filter(Boolean)
    : [];

  const videoUrls = parseVideoUrls(listing.videoUrl);
  const videoEmbeds = videoUrls.map(getVideoEmbed);

  const agent = activeAgent;
  const mapsUrl =
    agent?.shopLatitude != null && agent?.shopLongitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${agent.shopLatitude},${agent.shopLongitude}`
      : null;
  // Fetch site settings for dynamic unlock pass pricing and fallback company info
  const siteSettings = await getSiteSettings();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      {unlocked === "1" && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Unlocked! Full details are below.
        </p>
      )}

      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-slate-400">{listing.masterProperty.masterId}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{listing.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {listing.masterProperty.locality ?? listing.masterProperty.city}, {listing.masterProperty.city}
          </p>
        </div>
        {isBuyer ? (
          <form action={toggleCartAction}>
            <input type="hidden" name="agentListingId" value={listing.id} />
            <input type="hidden" name="redirectTo" value={`/listings/${listing.slug}`} />
            <button
              type="submit"
              className={`h-9 shrink-0 rounded-full border px-3 text-sm font-semibold ${
                inCart ? "border-green-300 bg-green-50 text-green-700" : "border-slate-200 text-slate-600 hover:border-brand-600"
              }`}
            >
              {inCart ? "In cart ✓" : "Add to cart"}
            </button>
          </form>
        ) : null}
        {isBuyer ? (
          <form action={toggleSavedAgentListing}>
            <input type="hidden" name="agentListingId" value={listing.id} />
            <input type="hidden" name="redirectTo" value={`/listings/${listing.slug}`} />
            <button
              type="submit"
              aria-label={isSaved ? "Remove from saved" : "Save listing"}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-lg ${
                isSaved
                  ? "border-red-200 bg-red-50 text-red-500"
                  : "border-slate-200 text-slate-400 hover:border-red-200 hover:text-red-500"
              }`}
            >
              ♥
            </button>
          </form>
        ) : (
          <Link
            href="/buyer/login"
            aria-label="Log in to save"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-lg text-slate-400 hover:border-red-200 hover:text-red-500"
          >
            ♡
          </Link>
        )}
      </div>

      {isBuyer && isSaved && listing.agentId && !hideBooked && (
        <form action={ringAgentListingAction} className="mt-4">
          <input type="hidden" name="agentListingId" value={listing.id} />
          <button
            type="submit"
            disabled={ringsRemainingToday <= 0}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-slate-900 px-5 py-3.5 text-sm font-bold text-amber-400 shadow-md shadow-slate-900/10 transition hover:bg-slate-800 hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
          >
            <span className="text-lg">🔔</span>
            {ringsRemainingToday > 0 ? (
              <span>
                Ring this channel partner{" "}
                <span className="text-amber-200/80 font-medium">
                  ({ringsRemainingToday} left today)
                </span>
              </span>
            ) : (
              <span>Ring used for today</span>
            )}
          </button>
        </form>
      )}

      {urgency.tier === "HOT_DEAL" && (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-gradient-to-r from-red-600 to-amber-600 px-4 py-2.5 text-white shadow-md">
          <div className="flex items-center gap-2">
            <span className="text-lg">🔥</span>
            <p className="text-sm font-bold">Hot Deal / Urgent Sale — Final 30 Days of Agreement</p>
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">
            {urgency.daysRemaining} days left
          </span>
        </div>
      )}
      {urgency.tier === "PRIORITY" && (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-amber-900">
          <p className="text-xs font-semibold">⚡ Priority Listing ({urgency.daysRemaining} days remaining on agreement)</p>
        </div>
      )}

      {listing.images.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {listing.images.map((image) => (
            <figure key={image.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={image.category === "OTHER" ? "" : IMAGE_CATEGORY_LABELS[image.category]}
                className="aspect-video w-full rounded-lg object-cover"
              />
              {image.category !== "OTHER" && (
                <figcaption className="absolute bottom-1 left-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                  {IMAGE_CATEGORY_LABELS[image.category]}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-slate-400">Price</p>
          <p className="font-semibold text-slate-900">{formatINR(listing.price)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Type</p>
          <p className="font-semibold text-slate-900">
            {PROPERTY_TYPE_LABELS[listing.propertyType] ?? listing.propertyType}
          </p>
        </div>
        {listing.bedrooms != null && (
          <div>
            <p className="text-xs text-slate-400">Bedrooms</p>
            <p className="font-semibold text-slate-900">{listing.bedrooms}</p>
          </div>
        )}
        {listing.areaSqft != null && (
          <div>
            <p className="text-xs text-slate-400">Area</p>
            <p className="font-semibold text-slate-900">{listing.areaSqft} sqft</p>
          </div>
        )}
      </div>

      {specRows.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">Property details</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {specRows.map((row) => (
              <div key={row.label}>
                <dt className="text-xs text-slate-400">{row.label}</dt>
                <dd className="text-sm font-semibold text-slate-900">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <p className="mt-6 whitespace-pre-line text-sm text-slate-700">{listing.description}</p>

      {amenities.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {amenities.map((amenity) => (
            <span key={amenity} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
              {amenity}
            </span>
          ))}
        </div>
      )}

      {nearbyRows.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Nearby places</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {nearbyRows.map((row) => (
              <div key={row.category} className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2">
                <span className="text-xl" aria-hidden="true">{row.emoji}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{row.category}</p>
                  <p className="truncate text-xs text-slate-500">{row.name ? `${row.name} · ` : ""}{row.distanceKm} km</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {videoEmbeds.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
              Video Tours & Virtual Walkthroughs
            </h2>
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-600">
              {videoEmbeds.length} {videoEmbeds.length === 1 ? "Video" : "Videos"}
            </span>
          </div>
          <div
            className={`mt-3 grid gap-4 ${
              videoEmbeds.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {videoEmbeds.map((video, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm"
              >
                {video.embedUrl ? (
                  <div className="relative aspect-video w-full">
                    <iframe
                      src={video.embedUrl}
                      title={`${listing.title} video tour ${idx + 1}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="absolute inset-0 h-full w-full"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-video w-full flex-col items-center justify-center bg-slate-900 p-4 text-center text-white">
                    <svg className="h-10 w-10 text-red-500" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" />
                    </svg>
                    <p className="mt-2 text-sm font-medium">Video Tour #{idx + 1}</p>
                    <a
                      href={video.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Watch Video
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        {isUnlocked ? (
          <>
            <p className="text-sm font-semibold text-green-700">Unlocked</p>
            {interest && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                {interest.acceptances.length > 0 ? (
                  <>
                    <p className="font-semibold">
                      {interest.acceptances.length === 1 ? "A channel partner has" : `${interest.acceptances.length} channel partners have`} taken your request and will call you.
                    </p>
                    <ul className="mt-2 space-y-1">
                      {interest.acceptances.map((a) => (
                        <li key={a.id}>
                          <b>{a.agent.user.name}</b> ({a.agent.agentCode})
                          {a.agent.user.phone ? ` · ${a.agent.user.phone}` : ""} ·{" "}
                          <Link href={`/shop/${a.agent.agentCode}`} className="font-bold underline">
                            see all their listings
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : interest.status === "CLOSED" ? (
                  <>We could not reach a partner right now. Our team will contact you shortly.</>
                ) : (
                  <>We have alerted the channel partner and partners near you. One of them will call you shortly. This page updates by itself.</>
                )}
              </div>
            )}
            <AutoRefresh active={interest ? interest.status !== "CLOSED" && interest.acceptances.length < 5 : false} seconds={8} />
            <p className="mt-2 text-sm text-slate-700">
              <span className="font-medium">Exact address:</span> {listing.exactAddress}
            </p>
            {agent ? (
              <>
                <p className="mt-1 text-sm text-slate-700">
                  <span className="font-medium">Channel Partner:</span> {agent.user.name} (
                  <span className="font-mono">{agent.agentCode}</span>)
                </p>
                {agent.shopName && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-medium">Shop:</span> {agent.shopName}
                  </p>
                )}
                {agent.user.phone && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-medium">Phone:</span> {agent.user.phone}
                  </p>
                )}
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block text-sm font-medium text-blue-600 hover:underline"
                  >
                    View shop location on Google Maps →
                  </a>
                )}
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-slate-700">
                  <span className="font-medium">Listed by:</span> Customer (Gold self-listing) — no
                  referring agent
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  <span className="font-medium">Location:</span>{" "}
                  {listing.masterProperty.locality ?? listing.masterProperty.city}
                </p>
                {siteSettings?.contactPhone && (
                  <p className="mt-1 text-sm text-slate-700">
                    <span className="font-medium">Company contact:</span> {siteSettings.contactPhone}
                  </p>
                )}
              </>
            )}

            {agent && unlock && (
              <SwitchAgentButton
                listingId={listing.id}
                switchedAlready={Boolean(unlock.switchedAgent)}
                expiresAt={unlock.expiresAt?.toISOString() ?? null}
              />
            )}

          </>
        ) : hideBooked ? (
          <p className="text-sm font-semibold text-slate-600">This property has been booked.</p>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Exact address, agent name, phone, and shop location are hidden. Unlock this listing for
              ₹{siteSettings.unlockPassAmount} to reveal them instantly.
            </p>
            {interest && interest.status !== "CLOSED" && (
              <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                Your number is verified and we have alerted the partner for this property. They will call you.
              </p>
            )}
            <div className="mt-3">
              {session?.user ? (
                <UnlockButton
                  agentListingId={listing.id}
                  slug={listing.slug}
                  amount={siteSettings.unlockPassAmount}
                />
              ) : (
                <Link
                  href={`/buyer/login?next=${encodeURIComponent(`/listings/${listing.slug}`)}`}
                  className="inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Verify your number
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
