import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { NOT_UNPAID } from "@/lib/listing";
import { buildSpecRows, PG_GENDER } from "@/lib/propertyTypeSpec";
import {
  createRazorpayOrder,
  getRazorpayKeyId,
  isRazorpayConfigured,
  verifyPaidOrder,
} from "@/lib/razorpay";

// Rs 100 buys 10 brochures; when the pack is used up the partner recharges again.
export const BROCHURE_PACK_PRICE = 100;
export const BROCHURE_PACK_CREDITS = 10;

export class BrochureError extends Error {}

export type BrochureData = {
  title: string;
  listingType: string; // RENT | SALE ...
  propertyType: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqft: number | null;
  price: number;
  locality: string | null;
  city: string;
  society: string | null;
  furnishing: string | null;
  floor: string | null;
  amenities: string[];
  nearby: string[];
  images: string[];
  propertyCode: string | null;
  // Not in brochures made before the poster design.
  deposit?: number | null;
  suitsFor?: string | null; // "Family", "Girls only"
  specs?: { label: string; value: string }[]; // what the poster does not already print big
  exterior?: string | null; // photo of the building, for the top of the poster
  agent: { name: string; code: string | null; phone: string | null; shop: string | null };
};

function splitList(s?: string | null): string[] {
  return (s ?? "")
    .split(/[,\n;|]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12);
}

type ListingRow = Parameters<typeof buildSpecRows>[1] & {
  title: string;
  slug: string;
  listingType: string;
  propertyType: string;
  price: number;
  superAreaSqft: number | null;
  amenities: string | null;
  nearbyAmenities: string | null;
  images: { url: string; category: string }[];
};

const ROOMS = ["LIVING_ROOM", "BEDROOM", "KITCHEN", "BATHROOM", "DINING", "BALCONY", "OTHER", "EXTERIOR", "FLOOR_PLAN"];

function brochureOf(row: ListingRow, place: { city: string; locality: string | null }, propertyCode: string | null) {
  const type = String(row.propertyType);
  const photos = [...row.images].sort((a, b) => ROOMS.indexOf(a.category) - ROOMS.indexOf(b.category));
  const exterior = photos.length > 1 ? photos.find((p) => p.category === "EXTERIOR") : undefined;
  return {
    sourceRef: row.slug,
    title: row.title,
    listingType: String(row.listingType),
    propertyType: type,
    bedrooms: row.bedrooms ?? null,
    bathrooms: row.bathrooms ?? null,
    areaSqft: row.superAreaSqft ?? row.areaSqft ?? null,
    price: row.price,
    locality: place.locality,
    city: place.city,
    society: row.societyName ?? null,
    furnishing: row.furnishing ?? null,
    floor: row.floorNumber != null ? `${row.floorNumber}${row.totalFloors ? ` of ${row.totalFloors}` : ""}` : null,
    amenities: splitList(row.amenities),
    nearby: (row.nearbyAmenities ?? "").split("|").map((x) => x.trim()).filter(Boolean),
    images: photos.filter((p) => p !== exterior).slice(0, 3).map((p) => p.url),
    exterior: exterior?.url ?? null,
    propertyCode,
    deposit: row.listingType === "RENT" ? (row.securityDeposit ?? null) : null,
    suitsFor: PG_GENDER.find((g) => g.value === row.pgGender)?.label ?? (row.listingType === "RENT" && row.bachelorFriendly === false ? "Family" : null),
    specs: buildSpecRows(type, {
      ...row, bedrooms: null, bathrooms: null, areaSqft: null, floorNumber: null, totalFloors: null, securityDeposit: null, furnishing: null, societyName: null, pgGender: null, bachelorFriendly: undefined,
    }),
  };
}

// Agent may type a property code (e.g. the master id), a listing slug, or paste
// the whole listing URL — all resolve to the same thing.
function normalizeRef(input: string) {
  let v = input.trim();
  if (!v) return "";
  try {
    if (/^https?:\/\//i.test(v)) {
      const u = new URL(v);
      v = u.pathname.split("/").filter(Boolean).pop() ?? "";
    }
  } catch {
    /* keep raw */
  }
  return v.split("?")[0].trim();
}

export async function resolvePropertyForBrochure(input: string): Promise<Omit<BrochureData, "agent"> & { sourceType: string; sourceRef: string }> {
  const ref = normalizeRef(input);
  if (!ref) throw new BrochureError("Property code ya listing link daaliye.");

  // 1. Channel-partner marketplace listing: by slug or by the property's master code.
  const listing = await prisma.agentListing.findFirst({
    where: {
      ...NOT_UNPAID,
      isDelisted: false,
      OR: [{ slug: ref }, { masterProperty: { masterId: { equals: ref } } }],
    },
    include: { masterProperty: true, images: { orderBy: { order: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  if (listing) {
    if (listing.isBooked) throw new BrochureError("Ye property book ho chuki hai, iska brochure nahi ban sakta.");
    return { sourceType: "AGENT_LISTING", ...brochureOf(listing, listing.masterProperty, listing.masterProperty.masterId) };
  }

  // 2. Website property by slug.
  const prop = await prisma.property.findFirst({
    where: { slug: ref },
    include: { images: { orderBy: { order: "asc" } } },
  });
  if (prop) return { sourceType: "PROPERTY", ...brochureOf(prop, prop, null) };

  throw new BrochureError("Ye property nahi mili. Sahi property code ya listing link daaliye.");
}

/**
 * Spends one credit and stores the brochure. No credit is taken when the property cannot be used, or when the partner
 * already has this same brochure (a second tap, or a retry after the answer got lost): they get that one back.
 */
export async function createBrochure(agentId: string, input: string) {
  const [agent, resolved] = await Promise.all([
    prisma.agentProfile.findUnique({
      where: { id: agentId },
      select: { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } },
    }),
    resolvePropertyForBrochure(input),
  ]);
  if (!agent) throw new BrochureError("Agent nahi mila.");

  const { sourceType, sourceRef, ...rest } = resolved;
  const data = JSON.stringify({
    ...rest,
    agent: {
      name: agent.user.name ?? "Channel Partner",
      code: agent.agentCode,
      phone: agent.user.phone,
      shop: agent.shopName,
    },
  } satisfies BrochureData);

  return prisma.$transaction(async (tx) => {
    // Two taps at once wait here for each other, so the second one finds the first one's brochure.
    await tx.$queryRaw`SELECT id FROM AgentProfile WHERE id = ${agentId} FOR UPDATE`;
    const last = await tx.brochure.findFirst({ where: { agentId, sourceType, sourceRef }, orderBy: { createdAt: "desc" } });
    if (last?.data === data) return { brochure: last, reused: true };
    const spent = await tx.agentProfile.updateMany({
      where: { id: agentId, brochureCredits: { gte: 1 } },
      data: { brochureCredits: { decrement: 1 } },
    });
    if (spent.count !== 1) {
      throw new BrochureError(`Credits khatam. ₹${BROCHURE_PACK_PRICE} recharge karke ${BROCHURE_PACK_CREDITS} aur brochure banaiye.`);
    }
    return { brochure: await tx.brochure.create({ data: { agentId, sourceType, sourceRef, title: resolved.title, data } }), reused: false };
  });
}

const linkKey = (id: string) =>
  createHmac("sha256", process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "dev-secret").update(`brochure:${id}`).digest("base64url").slice(0, 22);

/** A link that opens the brochure without signing in: the partner's phone browser has no session, nor does a customer. */
export const brochurePath = (id: string) => `/brochure/${id}?k=${linkKey(id)}`;

export function isBrochureKey(id: string, key: string | undefined) {
  const a = Buffer.from(key ?? "");
  const b = Buffer.from(linkKey(id));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createBrochureRechargeOrder(agentId: string) {
  if (!isRazorpayConfigured()) throw new BrochureError("Online payment abhi set up nahi hai. Thodi der baad try kijiye.");
  const order = await createRazorpayOrder(BROCHURE_PACK_PRICE, `brochure_${agentId}_${Date.now()}`);
  if (!order) throw new BrochureError("Payment abhi available nahi hai. Thodi der baad try kijiye.");
  return {
    order,
    keyId: getRazorpayKeyId(),
    amount: BROCHURE_PACK_PRICE,
    credits: BROCHURE_PACK_CREDITS,
  };
}

export async function confirmBrochureRecharge(
  agentId: string,
  p: { razorpayOrderId?: string | null; razorpayPaymentId?: string | null; razorpaySignature?: string | null }
) {
  if (!p.razorpayOrderId || !p.razorpayPaymentId || !p.razorpaySignature) {
    throw new BrochureError("Payment details missing.");
  }
  const ok = await verifyPaidOrder({
    orderId: p.razorpayOrderId,
    paymentId: p.razorpayPaymentId,
    signature: p.razorpaySignature,
    amountRupees: BROCHURE_PACK_PRICE,
    receiptPrefix: `brochure_${agentId}_`,
  });
  if (!ok) throw new BrochureError("Payment verify nahi hui.");
  const dup = await prisma.brochureRecharge.findFirst({ where: { razorpayPaymentId: p.razorpayPaymentId } });
  if (dup) return dup; // same payment can never credit twice
  return grantBrochureCredits(agentId, {
    amount: BROCHURE_PACK_PRICE,
    credits: BROCHURE_PACK_CREDITS,
    source: "PAID",
    razorpayOrderId: p.razorpayOrderId,
    razorpayPaymentId: p.razorpayPaymentId,
  });
}

export async function grantBrochureCredits(
  agentId: string,
  d: { amount: number; credits: number; source: "PAID" | "ADMIN"; razorpayOrderId?: string | null; razorpayPaymentId?: string | null; note?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    await tx.agentProfile.update({ where: { id: agentId }, data: { brochureCredits: { increment: d.credits } } });
    return tx.brochureRecharge.create({
      data: {
        agentId,
        amount: d.amount,
        credits: d.credits,
        source: d.source,
        razorpayOrderId: d.razorpayOrderId ?? null,
        razorpayPaymentId: d.razorpayPaymentId ?? null,
        note: d.note ?? null,
      },
    });
  });
}
