import { matchListingToWatches } from "@/lib/watchlist";
import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/slug";
import { getOrCreateMasterProperty } from "@/lib/masterProperty";
import { fillNearbyForAgentListing } from "@/lib/amenityLookup";
import { formatINR, IMAGE_CATEGORY_LABELS } from "@/lib/format";
import { Prisma, type PropertyImageCategory } from "@/generated/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { absoluteUrl } from "@/lib/seo";
import { listingPlanDays, splitListingFee } from "@/lib/commission";
import { normalizeForType } from "@/lib/propertyTypeSpec";

export class ListingServiceError extends Error {}

async function uniqueListingSlug(title: string) {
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

export type CreateAgentListingInput = {
  masterPropertyId?: string | null;
  city: string;
  locality?: string | null;
  latitude: number;
  longitude: number;
  title: string;
  description: string;
  listingType: "SALE" | "RENT";
  propertyType: "APARTMENT" | "PENTHOUSE" | "DUPLEX" | "VILLA" | "INDEPENDENT_HOUSE" | "PLOT" | "COMMERCIAL" | "OFFICE" | "SHOP" | "WAREHOUSE" | "BUILDER_FLOOR" | "FARM_HOUSE" | "LAND" | "COMMERCIAL_PLOT" | "CAFE_RESTAURANT" | "PG" | "BUSINESS_SETUP";
  commercialSubtype?: string | null;
  pgGender?: string | null;
  pgSharing?: string | null;
  foodIncluded?: boolean;
  furnishing?: string | null;
  floorNumber?: number | null;
  totalFloors?: number | null;
  carpetAreaSqft?: number | null;
  superAreaSqft?: number | null;
  facingDirection?: string | null;
  maintenanceCharges?: number | null;
  securityDeposit?: number | null;
  bachelorFriendly?: boolean;
  societyName?: string | null;
  /** Type-specific extras (plot dimensions, PG rules, ...): see propertyTypeSpec.ts. */
  typeDetails?: unknown;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqft?: number | null;
  price: number;
  exactAddress: string;
  amenities?: string | null;
  videoUrl?: string | null;
  images: string[];
  /** Which room each photo shows, by photo URL (KITCHEN, BATHROOM, ...). Untagged photos are OTHER. */
  imageTags?: Record<string, string> | null;
  listingPlan?: "BASIC" | "GOLD";
};

/**
 * A listing for the public property lists: no exact address, map point, payment ids or partner record. Those open on the
 * property's own page, after paying.
 */
export function publicListing<
  T extends { exactAddress: unknown; masterPropertyId: unknown; razorpayOrderId: unknown; razorpayPaymentId: unknown; paymentStatus: unknown; statusNote: unknown;
    masterProperty: { masterId: string; city: string; locality: string | null }; agent: { agentCode: string | null; primeStatus: boolean; verifiedAt?: Date | null } | null },
>(l: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { exactAddress, masterPropertyId, razorpayOrderId, razorpayPaymentId, paymentStatus, statusNote, masterProperty, agent, ...rest } = l;
  return {
    ...rest,
    masterProperty: { masterId: masterProperty.masterId, city: masterProperty.city, locality: masterProperty.locality },
    agent: agent && { agentCode: agent.agentCode, primeStatus: agent.primeStatus, verifiedAt: agent.verifiedAt ?? null },
  };
}

/** Prisma filter: leaves out a partner's own listings whose plan is not paid yet. They are hidden and count for nothing. */
export const NOT_UNPAID = { NOT: { selfListed: true, approvalStatus: "PENDING" as const } };

function imageCategory(tag: unknown): PropertyImageCategory {
  return typeof tag === "string" && tag in IMAGE_CATEGORY_LABELS ? (tag as PropertyImageCategory) : "OTHER";
}

/** The property itself, as it is saved: no owner, plan, status or place. */
function detailColumns(input: Omit<ListingEdit, "images" | "imageTags">) {
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    exactAddress: input.exactAddress.trim(),
    price: input.price,
    bedrooms: input.bedrooms ?? null,
    bathrooms: input.bathrooms ?? null,
    areaSqft: input.areaSqft ?? null,
    commercialSubtype: input.commercialSubtype ?? null,
    pgGender: input.pgGender ?? null,
    pgSharing: input.pgSharing ?? null,
    foodIncluded: input.foodIncluded ?? false,
    furnishing: input.furnishing ?? null,
    floorNumber: input.floorNumber ?? null,
    totalFloors: input.totalFloors ?? null,
    carpetAreaSqft: input.carpetAreaSqft ?? null,
    facingDirection: input.facingDirection ?? null,
    maintenanceCharges: input.maintenanceCharges ?? null,
    securityDeposit: input.securityDeposit ?? null,
    bachelorFriendly: input.bachelorFriendly ?? true,
    societyName: input.societyName ?? null,
    typeDetails: input.typeDetails ?? Prisma.DbNull,
  };
}

/** What a partner may change on a saved listing. Its place, type, sale / rent, plan and status stay as they are. */
export type ListingEdit = Omit<
  CreateAgentListingInput,
  "masterPropertyId" | "city" | "locality" | "latitude" | "longitude" | "listingType" | "propertyType" | "superAreaSqft" | "listingPlan"
>;

/** The partner who has the listing may change it until a buyer has booked it. */
export const canEditListing = (l: { source: string; isBooked: boolean }) => l.source === "AGENT" && !l.isBooked;

/** Amenities or a video link left out (a form without that box) stay as they are. */
export async function updateAgentListing(agentProfileId: string, listingId: string, rawInput: ListingEdit) {
  const listing = await prisma.agentListing.findFirst({
    where: { id: listingId, agentId: agentProfileId },
    select: { source: true, isBooked: true, listingType: true, propertyType: true, images: { select: { url: true, category: true } } },
  });
  if (!listing) throw new ListingServiceError("This property is not in your listings.");
  if (!canEditListing(listing)) throw new ListingServiceError("This property is booked, so its details cannot be changed.");
  const input = normalizeForType(listing.propertyType, { ...rawInput, listingType: listing.listingType });
  if (!input.title.trim() || !input.description.trim() || !input.exactAddress.trim() || !Number.isFinite(input.price) || input.price <= 0) {
    throw new ListingServiceError("Please fill the title, description, address and price.");
  }
  const oldTags = Object.fromEntries(listing.images.map((i) => [i.url, i.category]));
  await prisma.$transaction([
    prisma.agentListingImage.deleteMany({ where: { agentListingId: listingId } }),
    prisma.agentListing.update({
      where: { id: listingId },
      data: {
        ...detailColumns(input),
        amenities: input.amenities === undefined ? undefined : input.amenities?.trim() || null,
        videoUrl: input.videoUrl === undefined ? undefined : input.videoUrl?.trim() || null,
        images: { create: input.images.map((url, order) => ({ url, order, category: imageCategory(input.imageTags?.[url] ?? oldTags[url]) })) },
      },
    }),
  ]);
}

/** The WhatsApp message a partner sends an owner about their listed property; the link only while buyers can open it. */
export function ownerMessage(l: { title: string; slug: string; approvalStatus: string; isDelisted: boolean; masterProperty: { masterId: string }; listingRequest: { ownerName: string } | null }) {
  if (!l.listingRequest) return null;
  const live = l.approvalStatus === "APPROVED" && !l.isDelisted;
  return `Hello ${l.listingRequest.ownerName}, I am your channel partner. This is about your property "${l.title}" (${l.masterProperty.masterId}).${live ? `\n${absoluteUrl(`/listings/${l.slug}`)}` : ""}`;
}

/** The end of a listing's id, enough to tell a partner's own listings apart in a link that carries several. */
export const shareKey = (listingId: string) => listingId.slice(-8);

/** One listing for a link the partner sends a customer (`base` + the keys, with commas); null while nobody can book it. */
export function shareInfo(
  l: { id: string; title: string; price: number; listingType: string; approvalStatus: string; isDelisted: boolean; isBooked: boolean; listingExpiresAt: Date | null; masterProperty: { locality: string | null; city: string } },
  agentCode: string | null,
) {
  const open = l.approvalStatus === "APPROVED" && !l.isDelisted && !l.isBooked && !(l.listingExpiresAt && l.listingExpiresAt.getTime() <= Date.now());
  if (!open || !agentCode) return null;
  const where = [l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", ");
  return {
    key: shareKey(l.id),
    line: `${l.title} - ${formatINR(l.price)}${l.listingType === "RENT" ? "/month" : ""}, ${where}`,
    base: absoluteUrl(`/shop/${encodeURIComponent(agentCode)}?for=all&only=`),
  };
}

/**
 * Saves a listing. An owner's listing is paid by the owner before this is called; one the partner makes must go through
 * createSelfListing() in selfListing.ts, which keeps it hidden until the partner has paid.
 */
export async function createAgentListing(
  agentProfileId: string,
  rawInput: CreateAgentListingInput,
  // selfListed: the partner's own "Self Property Sell & Rent Out" listing. It is hidden until its listing plan is
  // paid (see src/lib/selfListing.ts) and earns no split.
  options: { needsAdminApproval?: boolean; selfListed?: boolean } = {},
) {
  const self = !!options.selfListed;
  const hidden = !!options.needsAdminApproval || self;
  // Fields that do not belong to the chosen property type (bedrooms on a plot, a society on a PG, ...) are dropped here,
  // whichever client sent them.
  const input = normalizeForType(rawInput.propertyType, rawInput);
  const title = input.title.trim();
  if (!title || !input.description.trim() || !input.exactAddress.trim()) {
    throw new ListingServiceError("validation");
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new ListingServiceError("validation");
  }
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) {
    throw new ListingServiceError("noLocation");
  }

  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId } });

  if (!agent || agent.status !== "APPROVED" || !agent.primeStatus) {
    throw new ListingServiceError("Active Channel Partner membership is required to list properties.");
  }

  const masterProperty = await getOrCreateMasterProperty({
    masterPropertyId: input.masterPropertyId,
    city: input.city,
    locality: input.locality,
    latitude: input.latitude,
    longitude: input.longitude,
  });

  // §3.15 — nearest Metro/Railway/Bus/Hospital/Grocery

  const listingPlan = input.listingPlan ?? "BASIC";
  const settings = await getSiteSettings();
  const { fee, agent: agentSplit, company: companySplit } = splitListingFee(settings.basicListingFee, settings);

  const now = new Date();
  const listingExpiresAt = new Date(now.getTime() + listingPlanDays(listingPlan) * 24 * 60 * 60 * 1000);
  const agreementExpiryDate = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000); // 6-Month agreement

  const listingAuto = !self && await canAutoCredit("GOLD_SPLIT", agentProfileId);
  const [listing] = await prisma.$transaction([
    prisma.agentListing.create({
      data: {
        masterPropertyId: masterProperty.id,
        agentId: agentProfileId,
        // Not public until the admin lists it (owner SELL requests).
        approvalStatus: hidden ? "PENDING" : "APPROVED",
        selfListed: self,
        paymentStatus: self ? "PENDING" : null,
        slug: await uniqueListingSlug(title),
        ...detailColumns(input),
        listingType: input.listingType,
        propertyType: input.propertyType,
        amenities: input.amenities?.trim() || null,
        // Filled in a moment later by fillNearbyForAgentListing (the public map servers can take 10+ seconds).
        videoUrl: input.videoUrl?.trim() || null,
        superAreaSqft: input.superAreaSqft ?? null,
        listingPlan,
        listingFee: fee,
        listingAgentSplit: self ? 0 : agentSplit,
        listingCompanySplit: self ? fee : companySplit,
        listingExpiresAt,
        isDelisted: false,
        agreementStartDate: now,
        agreementExpiryDate,
        images: { create: input.images.map((url, order) => ({ url, order, category: imageCategory(input.imageTags?.[url]) })) },
      },
      include: { images: true, masterProperty: true },
    }),
    // Listing fee split credited to agent wallet (skipped when the admin handles it by hand)
    ...(listingAuto
      ? [
          prisma.agentProfile.update({
            where: { id: agentProfileId },
            data: { walletBalance: { increment: agentSplit } },
          }),
          prisma.commissionLedgerEntry.create({
            data: {
              agentId: agentProfileId,
              type: "GOLD_SPLIT",
              amount: agentSplit,
              note: `Partner share of the ₹${fee} listing fee for "${title}"`,
            },
          }),
        ]
      : []),
  ]);

  if (!hidden) void matchListingToWatches(listing.id).catch(() => {});
  // Mall, school, college, hospital, metro, ... from map data: the listing is saved first, these appear seconds later.
  void fillNearbyForAgentListing(listing.id, input.latitude, input.longitude);
  return listing;
}

export async function getListingsForAgent(agentProfileId: string) {
  return prisma.agentListing.findMany({
    where: { agentId: agentProfileId },
    include: {
      images: true,
      masterProperty: true,
      _count: { select: { unlocks: true } },
      // The owner behind a listing the partner verified on site (name, phone, plan paid, verification date).
      listingRequest: {
        select: { ownerName: true, ownerPhone: true, ownerEmail: true, plan: true, purpose: true, amount: true, status: true, paidAt: true, acceptedAt: true, linkSentAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export type PublicListingFilters = {
  city?: string;
  listingType?: "SALE" | "RENT";
  customerUserId?: string;
  referringAgentCode?: string;
  latitude?: number;
  longitude?: number;
};

// Client Rule:
// 1. Jis agent ne property upload ki wo uske customer ko pehle show hogi (Tier 1: Direct Agent)
// 2. Us agent ke dwara naye agent ne jo property upload ki hai uske baad aage aage wo show hogi (Tier 2: Downline Network)
// 3. Uske baad 1-5 km radius wali property show hogi (Tier 3: Local Radius & Global Feed)
// 4. Non-renewal deprioritized agents sorted last.
export async function getPublicListings(filters?: PublicListingFilters) {
  let directAgentProfileId: string | null = null;
  const downlineAgentIds = new Set<string>();

  // Determine referring agent if customer or code is provided
  if (filters?.customerUserId) {
    const customer = await prisma.user.findUnique({
      where: { id: filters.customerUserId },
      select: { referredByAgentId: true },
    });
    if (customer?.referredByAgentId) {
      directAgentProfileId = customer.referredByAgentId;
    }
  }

  if (!directAgentProfileId && filters?.referringAgentCode) {
    const refAgent = await prisma.agentProfile.findUnique({
      where: { agentCode: filters.referringAgentCode.trim().toUpperCase() },
      select: { id: true },
    });
    if (refAgent) {
      directAgentProfileId = refAgent.id;
    }
  }

  if (directAgentProfileId) {
    // Fetch downline agents (agents referred by this direct agent)
    const downline = await prisma.agentProfile.findMany({
      where: { referringAgentId: directAgentProfileId },
      select: { id: true },
    });
    for (const d of downline) {
      downlineAgentIds.add(d.id);
    }
  }

  const listings = await prisma.agentListing.findMany({
    where: {
      approvalStatus: "APPROVED",
      isDelisted: false,
      ...(filters?.city ? { masterProperty: { OR: [{ city: { contains: filters.city } }, { locality: { contains: filters.city } }] } } : {}),
      ...(filters?.listingType ? { listingType: filters.listingType } : {}),
    },
    include: { images: true, masterProperty: true, agent: true },
    orderBy: [
      { agent: { visibilityDeprioritized: "asc" } },
      { agreementExpiryDate: "asc" },
      { agent: { primeStatus: "desc" } },
      { createdAt: "desc" },
    ],
  });

  // If no direct agent attribution, return listings in standard order
  if (!directAgentProfileId) {
    return listings;
  }

  // Tiered sorting:
  // Tier 1 (rank 0): Direct Agent's properties
  // Tier 2 (rank 1): Downline Agent's properties
  // Tier 3 (rank 2): Other active properties
  // Tier 4 (rank 3): Deprioritized properties
  return listings.sort((a, b) => {
    const getRank = (item: (typeof listings)[0]) => {
      if (item.agent?.visibilityDeprioritized) return 3;
      if (item.agentId === directAgentProfileId) return 0;
      if (item.agentId && downlineAgentIds.has(item.agentId)) return 1;
      return 2;
    };

    const rankA = getRank(a);
    const rankB = getRank(b);

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    // Secondary sort: agreementExpiryDate ASC
    const dateA = a.agreementExpiryDate ? a.agreementExpiryDate.getTime() : Infinity;
    const dateB = b.agreementExpiryDate ? b.agreementExpiryDate.getTime() : Infinity;
    return dateA - dateB;
  });
}

export async function getListingBySlug(slug: string) {
  return prisma.agentListing.findUnique({
    where: { slug },
    include: { images: true, masterProperty: true, agent: { include: { user: true } } },
  });
}
