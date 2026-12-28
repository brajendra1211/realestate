import { AutoRefresh } from "@/components/AutoRefresh";
import Link from "next/link";
import {
  BedDouble,
  BellRing,
  Building2,
  Check,
  Flame,
  Heart,
  Lock,
  LockOpen,
  MapPin,
  Ruler,
  ShoppingCart,
  Zap,
} from "lucide-react";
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
import { buzzerFor, partnersOfListing } from "@/lib/buyerInterest";
import { PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";
import { PartnerContacts } from "@/components/PartnerContacts";
import { YourPartnerCard } from "@/components/YourPartnerCard";
import { buildSpecRows } from "@/lib/propertyTypeSpec";
import { fillNearbyForAgentListing, parseNearbyNote } from "@/lib/amenityLookup";
import { formatINR, parseVideoUrls, getVideoEmbed, PROPERTY_TYPE_LABELS } from "@/lib/format";
import { PropertyGallery } from "@/components/PropertyGallery";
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
  const isPartner = session?.user.role === "AGENT";
  const [unlock, savedEntry, buzzer] = await Promise.all([
    isBuyer ? getUnlockForBuyer(session!.user.id, listing.id) : null,
    isBuyer
      ? prisma.savedAgentListing.findUnique({
          where: { userId_agentListingId: { userId: session!.user.id, agentListingId: listing.id } },
        })
      : null,
    buzzerFor(session?.user, listing),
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
  // For another partner: who to call about this property.
  const contacts = isPartner && isUnlocked ? (await partnersOfListing(listing.id)).filter((p) => p.userId !== session!.user.id) : [];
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

  const facts = [
    { icon: Building2, label: "Type", value: PROPERTY_TYPE_LABELS[listing.propertyType] ?? listing.propertyType },
    listing.bedrooms != null && { icon: BedDouble, label: "Bedrooms", value: String(listing.bedrooms) },
    listing.areaSqft != null && { icon: Ruler, label: "Area", value: `${listing.areaSqft} sqft` },
  ].filter((f) => f !== false);
  const card = "rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft sm:p-6";
  const cardTitle = "font-display text-lg text-ink";
  const roundButton =
    "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border transition active:scale-90";

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      {unlocked === "1" && (
        <p className="mb-4 rounded-2xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">
          Unlocked! Full details are below.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="space-y-4 lg:col-span-8">
          <PropertyGallery images={listing.images} title={listing.title} />

          {urgency.tier === "HOT_DEAL" && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-red-600 to-amber-600 px-4 py-3 text-white shadow-md">
              <p className="flex items-center gap-2 text-sm font-bold">
                <Flame className="h-5 w-5 shrink-0" /> Hot Deal / Urgent Sale — Final 30 Days of Agreement
              </p>
              <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                {urgency.daysRemaining} days left
              </span>
            </div>
          )}
          {urgency.tier === "PRIORITY" && (
            <p className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              <Zap className="h-4 w-4 shrink-0" /> Priority Listing ({urgency.daysRemaining} days remaining on agreement)
            </p>
          )}

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-3xl text-brand-700">{formatINR(listing.price)}</p>
              <h1 className="mt-1 text-xl font-bold leading-snug text-ink sm:text-2xl">{listing.title}</h1>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-500">
                <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
                {listing.masterProperty.locality ?? listing.masterProperty.city}, {listing.masterProperty.city}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-400">{listing.masterProperty.masterId}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {isBuyer ? (
                <>
                  <form action={toggleCartAction}>
                    <input type="hidden" name="agentListingId" value={listing.id} />
                    <input type="hidden" name="redirectTo" value={`/listings/${listing.slug}`} />
                    <button
                      type="submit"
                      aria-label={inCart ? "Remove from cart" : "Add to cart"}
                      title={inCart ? "In cart" : "Add to cart"}
                      className={`${roundButton} ${
                        inCart
                          ? "border-green-300 bg-green-50 text-green-700"
                          : "border-slate-200 bg-white text-slate-500 hover:border-brand-600 hover:text-brand-600"
                      }`}
                    >
                      {inCart ? <Check className="h-5 w-5" /> : <ShoppingCart className="h-5 w-5" />}
                    </button>
                  </form>
                  <form action={toggleSavedAgentListing}>
                    <input type="hidden" name="agentListingId" value={listing.id} />
                    <input type="hidden" name="redirectTo" value={`/listings/${listing.slug}`} />
                    <button
                      type="submit"
                      aria-label={isSaved ? "Remove from saved" : "Save listing"}
                      className={`${roundButton} ${
                        isSaved
                          ? "border-red-200 bg-red-50 text-red-500"
                          : "border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:text-red-500"
                      }`}
                    >
                      <Heart className={`h-5 w-5 ${isSaved ? "fill-current" : ""}`} />
                    </button>
                  </form>
                </>
              ) : (
                <Link
                  href="/buyer/login"
                  aria-label="Log in to save"
                  className={`${roundButton} border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:text-red-500`}
                >
                  <Heart className="h-5 w-5" />
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {facts.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-soft sm:p-4">
                <Icon className="h-5 w-5 text-brand-600" />
                <p className="mt-2 text-[11px] font-semibold text-slate-400">{label}</p>
                <p className="text-sm font-bold leading-snug text-ink">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <aside className="lg:col-span-4 lg:row-span-2">
          <div className="space-y-4 lg:sticky lg:top-24">
            <div className={card}>
              {isUnlocked ? (
                <>
                  <p className="flex items-center gap-2 font-display text-lg text-emerald-700">
                    <LockOpen className="h-5 w-5" /> Unlocked
                  </p>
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
                                <Link href={`/shop/${a.agent.agentCode}?for=all`} className="font-bold underline">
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
                  {contacts.length > 0 ? (
                    <PartnerContacts partners={contacts} title={listing.title} />
                  ) : agent ? (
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
                          className="mt-4 flex h-11 items-center justify-center gap-2 rounded-2xl bg-brand-50 px-4 text-sm font-bold text-brand-700 transition hover:bg-brand-100"
                        >
                          View shop location on Google Maps →
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-sm text-slate-700">
                        <span className="font-medium">Listed by:</span> Customer (self-listing) — no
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

                  {agent && unlock && !buzzer.buzz && !buzzer.elsewhere && (
                    <SwitchAgentButton
                      listingId={listing.id}
                      switchedAlready={Boolean(unlock.switchedAgent)}
                      expiresAt={unlock.expiresAt?.toISOString() ?? null}
                    />
                  )}

                </>
              ) : hideBooked || (isPartner && listing.isBooked) ? (
                <p className="text-sm font-semibold text-slate-600">This property has been booked.</p>
              ) : (
                <>
                  <p className="flex items-center gap-2 font-display text-lg text-ink">
                    <Lock className="h-5 w-5 text-brand-600" /> Contact is locked
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {isPartner
                      ? `Does your buyer like this property? Open it for ₹${PARTNER_UNLOCK_FEE} to see the full address, and the name and number of the partner who has it.`
                      : `Exact address, agent name, phone, and shop location are hidden. Unlock this listing for ₹${siteSettings.unlockPassAmount} to reveal them instantly.`}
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
                        amount={isPartner ? PARTNER_UNLOCK_FEE : siteSettings.unlockPassAmount}
                      />
                    ) : (
                      <Link
                        href={`/buyer/login?next=${encodeURIComponent(`/listings/${listing.slug}`)}`}
                        className="flex h-12 items-center justify-center rounded-2xl bg-brand-600 px-5 text-[15px] font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]"
                      >
                        Verify your number
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>

            {isBuyer && buzzer.elsewhere && !hideBooked && <YourPartnerCard buzz={buzzer.elsewhere} />}
            {isBuyer && buzzer.canBuzz && (isSaved || isUnlocked) && (
              <form action={ringAgentListingAction}>
                <input type="hidden" name="agentListingId" value={listing.id} />
                <button
                  type="submit"
                  className="flex h-13 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-ink px-5 py-3.5 text-sm font-bold text-neon-300 shadow-lift transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <BellRing className="h-5 w-5" />
                  {buzzer.buzz ? "Buzz again" : "Buzzer: ring partners"}
                </button>
              </form>
            )}
          </div>
        </aside>

        <div className="space-y-4 lg:col-span-8">
          <section className={card}>
            <h2 className={cardTitle}>About this property</h2>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{listing.description}</p>
            {amenities.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {amenities.map((amenity) => (
                  <span key={amenity} className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                    {amenity}
                  </span>
                ))}
              </div>
            )}
          </section>

          {specRows.length > 0 && (
            <section className={card}>
              <h2 className={cardTitle}>Property details</h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {specRows.map((row) => (
                  <div key={row.label}>
                    <dt className="text-xs text-slate-400">{row.label}</dt>
                    <dd className="text-sm font-semibold text-ink">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {nearbyRows.length > 0 && (
            <section className={card}>
              <h2 className={cardTitle}>Nearby places</h2>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {nearbyRows.map((row) => (
                  <div key={row.category} className="flex items-center gap-3 rounded-2xl bg-canvas px-3.5 py-3">
                    <span className="text-xl" aria-hidden="true">{row.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{row.category}</p>
                      <p className="truncate text-xs text-slate-500">{row.name ? `${row.name} · ` : ""}{row.distanceKm} km</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {videoEmbeds.length > 0 && (
            <section className={card}>
              <div className="flex items-center justify-between gap-3">
                <h2 className={cardTitle}>Video tours</h2>
                <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-600">
                  {videoEmbeds.length} {videoEmbeds.length === 1 ? "Video" : "Videos"}
                </span>
              </div>
              <div className={`mt-4 grid gap-4 ${videoEmbeds.length === 1 ? "" : "sm:grid-cols-2"}`}>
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
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
