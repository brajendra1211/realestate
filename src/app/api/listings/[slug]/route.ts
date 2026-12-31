import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getListingBySlug } from "@/lib/listing";
import { getWebsiteListingDetail } from "@/lib/websiteListings";
import { canSeeFullListing, canViewListing } from "@/lib/access";
import { getSiteSettings } from "@/lib/site-settings";
import { recordListingView } from "@/lib/listingViews";
import { sectionedSpecRows } from "@/lib/propertyTypeSpec";
import { fillNearbyForAgentListing, parseNearbyNote } from "@/lib/amenityLookup";
import { buzzerFor, partnersOfListing } from "@/lib/buyerInterest";
import { PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";
import { isBookedAwayFrom } from "@/lib/booking";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const listing = await getListingBySlug(slug);
  if (!listing) {
    const websiteListing = await getWebsiteListingDetail(slug);
    if (websiteListing) return NextResponse.json(websiteListing);
    return NextResponse.json({ error: "notFound" }, { status: 404 });
  }

  const session = await auth();
  if (!(await canViewListing(session?.user, listing))) return NextResponse.json({ error: "notFound" }, { status: 404 });
  await recordListingView(listing.id, session?.user?.id);
  // Older listings (or a lookup that failed earlier) get their nearby places the first time somebody opens them.
  if (!listing.nearbyAmenities) void fillNearbyForAgentListing(listing.id, listing.masterProperty.latitude, listing.masterProperty.longitude);
  // Paid buyers see every listing in full; an owner sees their own listing without paying again.
  // A booked property shows no contact section to anyone but the buyer who booked it.
  const isUnlocked = !(await isBookedAwayFrom(listing, session?.user)) && (await canSeeFullListing(session?.user, listing.id));

  const teaser = {
    id: listing.id,
    slug: listing.slug,
    title: listing.title,
    description: listing.description,
    listingType: listing.listingType,
    propertyType: listing.propertyType,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    areaSqft: listing.areaSqft,
    // Labelled, type-specific details (a plot's dimensions, a PG's sharing and meals, ...), ready to display.
    specs: sectionedSpecRows(listing.propertyType, listing),
    price: listing.price,
    amenities: listing.amenities,
    // Nearby mall, school, college, hospital, metro, ... found from map data: [{ category, name, distanceKm, emoji }]
    nearby: parseNearbyNote(listing.nearbyAmenities),
    videoUrl: listing.videoUrl,
    images: listing.images,
    masterPropertyId: listing.masterProperty.masterId,
    city: listing.masterProperty.city,
    locality: listing.masterProperty.locality,
    unlocked: false,
    isBooked: listing.isBooked,
  };

  const settingsNow = await getSiteSettings();
  const unlockFee = session?.user?.role === "AGENT" ? PARTNER_UNLOCK_FEE : settingsNow.unlockPassAmount;
  const { buzz, canBuzz, yourPartner: mine, changing } = await buzzerFor(session?.user, listing);
  // A buyer has one partner: on every property the app shows that partner instead of the Buzzer button.
  const yourPartner = mine && !listing.isBooked ? { name: mine.partner?.name, code: mine.partner?.code, phone: mine.partner?.phone, waitingFor: mine.waitingFor } : null;

  if (!isUnlocked) {
    // Not signed in: only the top card (photos, price, place, basics). Everything else shows after the visitor
    // gives name + number and verifies the OTP in the app.
    if (!session?.user) {
      return NextResponse.json({
        ...teaser,
        description: "",
        specs: [],
        amenities: null,
        nearby: [],
        videoUrl: null,
        detailsLocked: true,
        unlockFee,
      });
    }
    return NextResponse.json({ ...teaser, detailsLocked: false, unlockFee, buzz, canBuzz, yourPartner, changing });
  }

  // Under the property: its first partner with a number, the other attached ones by name and code only, and the state
  // of this person's own buzzer (buyers and owners can ring from here).
  const partners = await partnersOfListing(listing.id);
  const unlockedExtras = { partners, buzz, canBuzz, yourPartner, changing, latitude: listing.masterProperty.latitude, longitude: listing.masterProperty.longitude };

  // §3.4: a Gold self-listing with no referring agent shows the company's
  // contact and the society's location instead of any specific agent's.
  if (!listing.agent) {
    const settings = await getSiteSettings();
    return NextResponse.json({
      ...teaser,
      ...unlockedExtras,
      unlockFee,
      detailsLocked: false,
      unlocked: true,
      exactAddress: listing.exactAddress,
      agentCode: null,
      agentName: null,
      agentPhone: settings.contactPhone,
      shopName: null,
      shopLatitude: null,
      shopLongitude: null,
    });
  }

  return NextResponse.json({
    ...teaser,
    ...unlockedExtras,
    unlockFee,
    detailsLocked: false,
    unlocked: true,
    exactAddress: listing.exactAddress,
    agentCode: listing.agent.agentCode,
    agentName: listing.agent.user.name,
    agentPhone: listing.agent.user.phone,
    shopName: listing.agent.shopName,
    shopLatitude: listing.agent.shopLatitude,
    shopLongitude: listing.agent.shopLongitude,
  });
}
