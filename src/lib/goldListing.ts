import { normalizeForType } from "@/lib/propertyTypeSpec";
import { matchListingToWatches } from "@/lib/watchlist";
import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { slugify } from "@/lib/slug";
import { getOrCreateMasterProperty } from "@/lib/masterProperty";
import { findNearbyAgents } from "@/lib/agentGeo";
import { emitToAgent } from "@/lib/socket";
import { filterAgentsByAlert } from "@/lib/agentAlerts";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { fillNearbyForAgentListing } from "@/lib/amenityLookup";
import { computeSplit } from "@/lib/commission";
import { getSiteSettings } from "@/lib/site-settings";
import type { ListingType, PropertyType } from "@/generated/prisma";

export class GoldListingServiceError extends Error {}

const AUTO_INJECT_RADIUS_KM = 5; // "1-5 km" — §3.4
const AUTO_INJECT_MAX_AGENTS = 50; // one-shot push, not a batched cascade

async function uniqueGoldListingSlug(title: string) {
  const base = slugify(title) || "listing";
  let slug = base;
  let suffix = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.agentListing.findUnique({ where: { slug } });
    if (!existing) return slug;
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
}

export type CreateGoldListingInput = {
  buyerId: string;
  referredByAgentCode?: string | null;
  title: string;
  description: string;
  listingType: ListingType;
  propertyType: PropertyType;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqft?: number | null;
  carpetAreaSqft?: number | null;
  floorNumber?: number | null;
  totalFloors?: number | null;
  furnishing?: string | null;
  facingDirection?: string | null;
  societyName?: string | null;
  maintenanceCharges?: number | null;
  securityDeposit?: number | null;
  bachelorFriendly?: boolean;
  pgGender?: string | null;
  pgSharing?: string | null;
  foodIncluded?: boolean;
  commercialSubtype?: string | null;
  /** Type-specific extras: see propertyTypeSpec.ts. */
  typeDetails?: unknown;
  price: number;
  city: string;
  locality?: string | null;
  latitude: number;
  longitude: number;
  exactAddress: string;
  amenities?: string | null;
  videoUrl?: string | null;
  images: string[];
};

function validate(input: CreateGoldListingInput) {
  if (!input.title.trim() || !input.description.trim() || !input.exactAddress.trim()) {
    throw new GoldListingServiceError("validation");
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new GoldListingServiceError("validation");
  }
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    throw new GoldListingServiceError("noLocation");
  }
}

// Same real-payment seam as unlock.ts/dispatch.ts: creates a Razorpay order
// (and throws when Razorpay is not configured; there is no free path). Validated up front so a bad submission fails before payment,
// not after.
export async function createGoldListingOrder(input: CreateGoldListingInput) {
  validate(input);
  if (!isRazorpayConfigured()) throw new GoldListingServiceError("paymentUnavailable");

  const settings = await getSiteSettings();
  const order = await createRazorpayOrder(settings.goldListingAmount, `gold_${input.buyerId}_${Date.now()}`);
  return { order, keyId: order ? process.env.RAZORPAY_KEY_ID ?? null : null };
}

export async function verifyAndCreateGoldListing(
  input: CreateGoldListingInput,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
) {
  validate(input);
  const settings = await getSiteSettings();
  const valid = await verifyPaidOrder({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
    amountRupees: settings.goldListingAmount,
    receiptPrefix: `gold_${input.buyerId}_`,
  });
  if (!valid) throw new GoldListingServiceError("invalidSignature");
  // One paid order creates one listing, however often this is replayed.
  const purchase = await prisma.goldListingPurchase.findFirst({
    where: { razorpayOrderId },
    include: { agentListing: { include: { images: true, masterProperty: true } } },
  });
  if (purchase) return purchase.agentListing;
  return createGoldListingRecord(input, razorpayOrderId);
}

// "Customer self-uploads... goes to company moderation queue... system
// auto-assigns a Master Property ID... revenue split on the ₹500: 50%
// instant credit to the referring agent's wallet" — §3.4. The referral
// commission is credited immediately on payment, independent of the
// listing's moderation outcome (moderation only gates whether it goes
// public/gets auto-injected, not whether the referral was earned).
async function createGoldListingRecord(rawInput: CreateGoldListingInput, razorpayOrderId: string | null) {
  const input = normalizeForType(rawInput.propertyType, rawInput);
  let referringAgentId: string | null = null;
  const referredByAgentCode = input.referredByAgentCode?.trim();
  if (referredByAgentCode) {
    const referrer = await prisma.agentProfile.findUnique({ where: { agentCode: referredByAgentCode } });
    if (referrer) referringAgentId = referrer.id;
  }

  const masterProperty = await getOrCreateMasterProperty({
    city: input.city,
    locality: input.locality,
    latitude: input.latitude,
    longitude: input.longitude,
  });

  const settings = await getSiteSettings();
  const { agentSplit: splitAgentShare, companySplit: splitCompanyShare } = computeSplit(
    settings.goldListingAmount,
    settings.goldAgentSplitPercent
  );
  const agentSplit = referringAgentId ? splitAgentShare : 0;
  const companySplit = referringAgentId ? splitCompanyShare : settings.goldListingAmount;

  const listing = await prisma.agentListing.create({
    data: {
      masterPropertyId: masterProperty.id,
      agentId: referringAgentId,
      source: "CUSTOMER_GOLD",
      approvalStatus: "PENDING",
      slug: await uniqueGoldListingSlug(input.title),
      title: input.title.trim(),
      description: input.description.trim(),
      listingType: input.listingType,
      propertyType: input.propertyType,
      bedrooms: input.bedrooms ?? null,
      bathrooms: input.bathrooms ?? null,
      areaSqft: input.areaSqft ?? null,
      carpetAreaSqft: input.carpetAreaSqft ?? null,
      floorNumber: input.floorNumber ?? null,
      totalFloors: input.totalFloors ?? null,
      furnishing: input.furnishing ?? null,
      facingDirection: input.facingDirection ?? null,
      societyName: input.societyName ?? null,
      maintenanceCharges: input.maintenanceCharges ?? null,
      securityDeposit: input.securityDeposit ?? null,
      bachelorFriendly: input.bachelorFriendly ?? true,
      pgGender: input.pgGender ?? null,
      pgSharing: input.pgSharing ?? null,
      foodIncluded: input.foodIncluded ?? false,
      commercialSubtype: input.commercialSubtype ?? null,
      typeDetails: input.typeDetails ?? undefined,
      price: input.price,
      exactAddress: input.exactAddress.trim(),
      amenities: input.amenities?.trim() || null,
      videoUrl: input.videoUrl?.trim() || null,
      listingPlan: "GOLD",
      listingFee: settings.goldListingAmount,
      listingAgentSplit: agentSplit,
      listingCompanySplit: companySplit,
      images: { create: input.images.map((url, order) => ({ url, order })) },
    },
    include: { images: true, masterProperty: true },
  });
  // Mall, school, college, hospital, metro, ... from map data, a moment after the listing is saved.
  void fillNearbyForAgentListing(listing.id, input.latitude, input.longitude);

  await prisma.goldListingPurchase.create({
    data: {
      agentListingId: listing.id,
      buyerId: input.buyerId,
      amount: settings.goldListingAmount,
      agentSplit,
      companySplit,
      razorpayOrderId,
    },
  });

  if (referringAgentId && (await canAutoCredit("GOLD_SPLIT", referringAgentId))) {
    const agent = await prisma.agentProfile.findUniqueOrThrow({
      where: { id: referringAgentId },
      include: { user: { select: { phone: true, email: true } } },
    });

    await prisma.$transaction([
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: referringAgentId,
          type: "GOLD_SPLIT",
          amount: agentSplit,
          refId: listing.id,
          note: `${settings.goldAgentSplitPercent}% of ₹${settings.goldListingAmount} Gold Membership self-listing "${listing.title}"`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: referringAgentId },
        data: { walletBalance: { increment: agentSplit } },
      }),
    ]);

    await notifyUser(
      agent.user,
      `A customer used your Channel Partner Code to self-list a property (Gold Membership). ₹${agentSplit} has been credited to your wallet.`,
      "Gold listing referral credited"
    );
  }

  return listing;
}

// "Goes to company moderation queue (anti-fake-listing check) before going live" — §3.4, PDF 1 Page 1 & PDF 2 Page 9.
export async function approveGoldListing(agentListingId: string) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000); // 90-day validity
  const agreementExpiry = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000); // 6-month agreement countdown

  const listing = await prisma.agentListing.update({
    where: { id: agentListingId },
    data: {
      approvalStatus: "APPROVED",
      listingExpiresAt: expiresAt,
      agreementStartDate: now,
      agreementExpiryDate: agreementExpiry,
      isDelisted: false,
    },
    include: {
      masterProperty: true,
      goldPurchase: { include: { buyer: true } },
    },
  });

  if (listing.goldPurchase?.buyer) {
    await notifyUser(
      listing.goldPurchase.buyer,
      `Your Gold Listing "${listing.title}" passed anti-fake moderation checks and is now LIVE on the platform! Valid for 90 days.`,
      "Gold Listing Approved & Live"
    );
  }

  await injectToNearbyAgents(listing.id, listing.masterProperty.latitude, listing.masterProperty.longitude);
  void matchListingToWatches(listing.id).catch(() => {});
  return listing;
}

export async function rejectGoldListing(agentListingId: string, reason?: string) {
  const listing = await prisma.agentListing.update({
    where: { id: agentListingId },
    data: { approvalStatus: "REJECTED" },
    include: { goldPurchase: { include: { buyer: true } } },
  });

  if (listing.goldPurchase?.buyer) {
    await notifyUser(
      listing.goldPurchase.buyer,
      `Your Gold Listing "${listing.title}" could not be approved. Reason: ${
        reason || "Failed verification checks (address/pricing sanity)"
      }. Please edit and resubmit.`,
      "Gold Listing Rejected"
    );
  }

  return listing;
}

// "Auto-injected into every active Prime Agent's CRM within a 1-5 km
// radius — agents do zero manual searching." A live push (Socket.io), not a
// persisted per-agent notification row — the agent-side feed
// (getGoldListingsForAgent below) is a live radius query, same reasoning as
// Phase 4's broadcasts: this is a one-shot push, not a stateful cascade.
async function injectToNearbyAgents(agentListingId: string, latitude: number, longitude: number) {
  const nearby = await filterAgentsByAlert(
    await findNearbyAgents(latitude, longitude, AUTO_INJECT_RADIUS_KM, AUTO_INJECT_MAX_AGENTS),
    "listingAlerts",
  );
  for (const agent of nearby) {
    emitToAgent(agent.agentProfileId, "listing:new-gold", { agentListingId });
  }
}

export async function getGoldListingsForModeration() {
  return prisma.agentListing.findMany({
    where: { source: "CUSTOMER_GOLD", approvalStatus: "PENDING" },
    include: { images: true, masterProperty: true, goldPurchase: true },
    orderBy: { createdAt: "asc" },
  });
}

// "Direct Customer Listing" feed — every APPROVED Gold listing within
// radius of this agent's own shop. Any Prime agent (not just the referring
// one) sees it and "can still visit and upload their own better-quality
// photos on top of the same Master ID" — §3.4.
export async function getGoldListingsForAgent(agentProfileId: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId } });
  if (!agent?.shopLatitude || !agent?.shopLongitude) return [];

  const { haversineDistanceKm } = await import("@/lib/geo");
  const listings = await prisma.agentListing.findMany({
    where: { source: "CUSTOMER_GOLD", approvalStatus: "APPROVED" },
    include: { images: true, masterProperty: true },
    orderBy: { createdAt: "desc" },
  });

  return listings
    .map((listing) => ({
      ...listing,
      distanceKm: haversineDistanceKm(
        { latitude: agent.shopLatitude!, longitude: agent.shopLongitude! },
        { latitude: listing.masterProperty.latitude, longitude: listing.masterProperty.longitude }
      ),
    }))
    .filter((listing) => listing.distanceKm <= AUTO_INJECT_RADIUS_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
