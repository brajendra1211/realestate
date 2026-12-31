import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { NOT_UNPAID } from "@/lib/listing";
import { notifyUser } from "@/lib/notify";
import { sendWhatsAppText, isWhatsAppConfigured } from "@/lib/whatsapp";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { normalizePhone, isValidMobile } from "@/lib/validators";
import { computeSplit } from "@/lib/commission";
import { canAutoCredit } from "@/lib/commissionMode";

/** Rent: the booking (token) amount is this share of the monthly rent, but never more than TOKEN_MAX. */
export const BOOKING_PERCENT = 10;
/** Sale: the booking (token) amount is this fixed sum. Rent: the most it can ever be (a rent above ₹5,00,000). */
export const SALE_TOKEN = 50000;

/** The partner's share of the token money; the rest stays with the company. */
export const BOOKING_AGENT_SPLIT_PERCENT = 50;
/** Whatever the token is, the partner never gets more than this; the rest stays with the company. */
export const BOOKING_AGENT_MAX_SHARE = 5000;

export class BookingError extends Error {}

export const bookingAmount = (price: number, listingType: string) =>
  listingType === "SALE" ? SALE_TOKEN : Math.min(SALE_TOKEN, Math.max(1, Math.round((price * BOOKING_PERCENT) / 100)));

/** The share to show next to the amount: 0 means a fixed sum (a sale, or a rent so high that the cap applies). */
export const bookingPercent = (price: number, listingType: string) =>
  listingType === "SALE" || (price * BOOKING_PERCENT) / 100 > SALE_TOKEN ? 0 : BOOKING_PERCENT;

const splitFields = (amount: number) => {
  const { agentSplit } = computeSplit(amount, BOOKING_AGENT_SPLIT_PERCENT);
  const agentShare = Math.min(agentSplit, BOOKING_AGENT_MAX_SHARE);
  return { agentShare, companyShare: amount - agentShare };
};

/**
 * Once a property is booked, only the buyer who booked it keeps the contact section (and anyone who works on it:
 * its partner, owner and the admin team). Everybody else sees the property only, with no address, no partner phone,
 * no Book now and no buzzer.
 */
export async function isBookedAwayFrom(listing: { id: string; isBooked: boolean }, user: { id: string; role: string } | undefined | null) {
  if (!listing.isBooked) return false;
  if (!user) return true;
  if (user.role !== "BUYER") return false;
  const mine = await prisma.propertyBooking.findFirst({ where: { agentListingId: listing.id, buyerId: user.id, status: "PAID" }, select: { id: true } });
  return !mine;
}

export async function bookingOrigin() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || process.env.AUTH_URL || "https://pronesto.in").replace(/\/$/, "");
}

/**
 * Who handles a listing for a buyer: the partner who listed it, otherwise the first approved partner attached to it.
 * Null for a company listing with nobody on it.
 */
export async function partnerForListing(listing: { id: string; agentId: string | null }) {
  if (listing.agentId) return listing.agentId;
  const attached = await prisma.agentListingAttachedAgent.findFirst({
    where: { agentListingId: listing.id, agent: { status: "APPROVED" } },
    orderBy: { createdAt: "asc" },
    select: { agentId: true },
  });
  return attached?.agentId ?? null;
}

/**
 * The buyer books a property from the app themselves. The booking goes to the partner who listed it (they get their
 * share of the token money once it is paid). Returns the pay link; an unpaid booking by the same buyer is reused.
 */
export async function createSelfBooking(input: { buyerUserId: string; agentListingId: string }) {
  const user = await prisma.user.findUnique({ where: { id: input.buyerUserId }, select: { name: true, phone: true } });
  if (!user) throw new BookingError("Please sign in to book.");
  const phone = normalizePhone(user.phone ?? "");
  if (!isValidMobile(phone)) throw new BookingError("Add your mobile number to your profile first, then book.");
  const listing = await prisma.agentListing.findUnique({ where: { id: input.agentListingId, ...NOT_UNPAID } });
  if (!listing || listing.isDelisted) throw new BookingError("Property not found.");
  if (listing.isBooked) throw new BookingError("This property is already booked.");
  // A listing with no partner behind it (added by the company itself) has nobody to credit.
  const partnerId = await partnerForListing(listing);
  if (!partnerId) throw new BookingError("This property cannot be booked online. Please contact us.");

  const existing = await prisma.propertyBooking.findFirst({
    where: { agentListingId: listing.id, buyerId: input.buyerUserId, status: "PENDING", selfBooked: true },
  });
  const booking =
    existing ??
    (await prisma.propertyBooking.create({
      data: {
        token: randomBytes(16).toString("hex"),
        agentListingId: listing.id,
        agentId: partnerId,
        buyerId: input.buyerUserId,
        selfBooked: true,
        buyerName: (user.name ?? "").trim() || "Buyer",
        buyerPhone: phone,
        listingPrice: listing.price,
        percent: bookingPercent(listing.price, listing.listingType),
        amount: bookingAmount(listing.price, listing.listingType),
        ...splitFields(bookingAmount(listing.price, listing.listingType)),
      },
    }));
  return { booking, url: `${await bookingOrigin()}/book/${booking.token}` };
}

/** The partner starts a booking for one of their properties and (if WhatsApp is set up) sends the buyer the pay link. */
export async function createBooking(input: { agentId: string; agentListingId: string; buyerName: string; buyerPhone: string }) {
  const name = input.buyerName.trim();
  const phone = normalizePhone(input.buyerPhone);
  if (name.length < 2) throw new BookingError("Enter the buyer's name.");
  if (!isValidMobile(phone)) throw new BookingError("Enter the buyer's 10-digit mobile number.");

  const listing = await prisma.agentListing.findUnique({
    where: { id: input.agentListingId, ...NOT_UNPAID },
    include: { attachedAgents: { select: { agentId: true } } },
  });
  if (!listing || listing.isDelisted) throw new BookingError("Property not found.");
  const mine = listing.agentId === input.agentId || listing.attachedAgents.some((a) => a.agentId === input.agentId);
  if (!mine) throw new BookingError("You can only book your own properties.");
  if (listing.isBooked) throw new BookingError("This property is already booked.");

  const booking = await prisma.propertyBooking.create({
    data: {
      token: randomBytes(16).toString("hex"),
      agentListingId: listing.id,
      agentId: input.agentId,
      buyerName: name,
      buyerPhone: phone,
      listingPrice: listing.price,
      percent: bookingPercent(listing.price, listing.listingType), // 0 = a fixed sum
      amount: bookingAmount(listing.price, listing.listingType),
      ...splitFields(bookingAmount(listing.price, listing.listingType)),
    },
  });
  const url = `${await bookingOrigin()}/book/${booking.token}`;
  let sent = false;
  if (isWhatsAppConfigured()) {
    sent = await sendWhatsAppText(
      phone,
      `Hello ${name}, book "${listing.title}" by paying the booking amount of ₹${booking.amount.toLocaleString("en-IN")}. Pay securely here: ${url}`
    );
  }
  return { booking, url, sent };
}

export async function getBookingByToken(token: string) {
  return prisma.propertyBooking.findUnique({
    where: { token },
    include: {
      agentListing: { include: { images: { take: 1, orderBy: { order: "asc" } }, masterProperty: true } },
      agent: { select: { agentCode: true, user: { select: { name: true, phone: true } } } },
    },
  });
}

export async function createBookingOrder(token: string) {
  const booking = await prisma.propertyBooking.findUnique({ where: { token }, include: { agentListing: { select: { isBooked: true } } } });
  if (!booking) throw new BookingError("Booking link not found.");
  if (booking.status === "PAID") throw new BookingError("This booking is already paid.");
  if (booking.status !== "PENDING") throw new BookingError("This booking link is no longer active.");
  if (booking.agentListing.isBooked) throw new BookingError("Sorry, this property has just been booked by someone else.");
  if (!isRazorpayConfigured()) throw new BookingError("Online payment is not set up yet.");
  const order = await createRazorpayOrder(booking.amount, `booking_${booking.id}`);
  if (!order) throw new BookingError("Could not start the payment. Please try again.");
  await prisma.propertyBooking.update({ where: { id: booking.id }, data: { razorpayOrderId: order.id } });
  return { order, booking };
}

/** Checks the payment, marks the booking paid and the property booked, and tells the partner. Safe to call twice. */
export async function confirmBooking(token: string, ids: { orderId?: string; paymentId?: string; signature?: string }) {
  const booking = await prisma.propertyBooking.findUnique({
    where: { token },
    include: { agentListing: { select: { title: true } }, agent: { include: { user: { select: { id: true, phone: true, email: true } } } } },
  });
  if (!booking) throw new BookingError("Booking link not found.");
  if (booking.status === "PAID") return booking;
  const ok = await verifyPaidOrder({
    orderId: ids.orderId,
    paymentId: ids.paymentId,
    signature: ids.signature,
    amountRupees: booking.amount,
    receiptPrefix: `booking_${booking.id}`,
  });
  if (!ok) throw new BookingError("Payment could not be verified.");
  return markBookingPaid(booking, ids);
}

type BookingForPaid = NonNullable<Awaited<ReturnType<typeof loadBookingForPaid>>>;
const loadBookingForPaid = (token: string) =>
  prisma.propertyBooking.findUnique({
    where: { token },
    include: { agentListing: { select: { title: true } }, agent: { include: { user: { select: { id: true, phone: true, email: true } } } } },
  });

/** After a verified payment: mark the booking paid and the property booked, credit the partner's share, tell the partner. */
export async function markBookingPaid(booking: BookingForPaid, ids: { orderId?: string; paymentId?: string; signature?: string }) {
  // The token money is split: the partner's share goes to their wallet (unless the admin credits this type by hand),
  // the rest stays with the company. Older bookings made before the split existed get it worked out here.
  // Always worked out now, so a booking opened before the cap existed is capped too.
  const split = splitFields(booking.amount);
  const autoCredit = split.agentShare > 0 && (await canAutoCredit("BOOKING_SPLIT", booking.agentId));
  const paid = await prisma.$transaction(async (tx) => {
    // Only the first confirmation counts, so paying twice (or two requests at once) never credits twice.
    const first = await tx.propertyBooking.updateMany({
      where: { id: booking.id, status: "PENDING" },
      data: { status: "PAID", paidAt: new Date(), razorpayOrderId: ids.orderId, razorpayPaymentId: ids.paymentId, ...split },
    });
    if (first.count === 0) return null;
    await tx.agentListing.update({ where: { id: booking.agentListingId }, data: { isBooked: true, bookedAt: new Date() } });
    // Nobody is to be buzzed for a property that is gone.
    await tx.buyerInterest.updateMany({ where: { agentListingId: booking.agentListingId, status: "OPEN" }, data: { status: "CLOSED", adminNote: "The property was booked." } });
    if (autoCredit) {
      await tx.commissionLedgerEntry.create({
        data: {
          agentId: booking.agentId,
          type: "BOOKING_SPLIT",
          amount: split.agentShare,
          refId: booking.id,
          note: `Partner share (${BOOKING_AGENT_SPLIT_PERCENT}%, at most ₹${BOOKING_AGENT_MAX_SHARE.toLocaleString("en-IN")}) of the ₹${booking.amount} token for "${booking.agentListing.title}"${booking.selfBooked ? " (booked by the buyer in the app)" : ""}`,
        },
      });
      await tx.agentProfile.update({ where: { id: booking.agentId }, data: { walletBalance: { increment: split.agentShare } } });
    }
    return tx.propertyBooking.findUnique({ where: { id: booking.id } });
  });
  if (!paid) return booking;
  await notifyUser(
    booking.agent.user,
    `Payment received: ${booking.buyerName} (${booking.buyerPhone}) paid ₹${booking.amount.toLocaleString("en-IN")} and booked "${booking.agentListing.title}". The property is now marked Booked.${
      autoCredit ? ` ₹${split.agentShare.toLocaleString("en-IN")} (your share, at most ₹${BOOKING_AGENT_MAX_SHARE.toLocaleString("en-IN")}) is credited to your wallet.` : ""
    }`
  ).catch(() => {});
  return paid;
}

/** Admin only: cancels or refunds a booking and frees the property again. */
export async function releaseBooking(bookingId: string, status: "CANCELLED" | "REFUNDED", reason?: string) {
  const b = await prisma.propertyBooking.findUnique({ where: { id: bookingId } });
  if (!b) throw new BookingError("Booking not found.");
  await prisma.$transaction(async (tx) => {
    await tx.propertyBooking.update({ where: { id: b.id }, data: { status, note: reason?.trim() || null } });
    if (b.status !== "PAID") return;
    await tx.agentListing.update({ where: { id: b.agentListingId }, data: { isBooked: false, bookedAt: null } });
    // The partner's share was paid out of this token; if it was credited, take it back.
    const credited = await tx.commissionLedgerEntry.aggregate({ where: { refId: b.id, type: "BOOKING_SPLIT" }, _sum: { amount: true } });
    const net = credited._sum.amount ?? 0;
    if (net > 0) {
      await tx.commissionLedgerEntry.create({
        data: { agentId: b.agentId, type: "BOOKING_SPLIT", amount: -net, refId: b.id, note: `Booking ${status.toLowerCase()}: partner share taken back` },
      });
      await tx.agentProfile.update({ where: { id: b.agentId }, data: { walletBalance: { decrement: net } } });
    }
  });
}

/** What the buyer tells us while booking (alternate number, email, optionally where they are). Only what is sent changes. */
export async function saveBuyerDetails(
  token: string,
  d: { city?: unknown; email?: unknown; altPhone?: unknown; visit?: unknown; latitude?: unknown; longitude?: unknown }
) {
  const b = await prisma.propertyBooking.findUnique({ where: { token }, select: { id: true, status: true } });
  if (!b) throw new BookingError("Booking link not found.");
  if (b.status !== "PENDING" && b.status !== "PAID") throw new BookingError("This booking link is no longer active.");
  const text = (v: unknown, max: number) => {
    const t = typeof v === "string" ? v.trim().slice(0, max) : "";
    return t || null;
  };
  const email = text(d.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BookingError("Enter a valid email address.");
  const altRaw = text(d.altPhone, 20);
  const altPhone = altRaw ? normalizePhone(altRaw) : null;
  if (altPhone && !isValidMobile(altPhone)) throw new BookingError("Enter a 10-digit alternate number.");
  const coord = (v: unknown, lim: number) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim ? v : null);
  await prisma.propertyBooking.update({
    where: { id: b.id },
    data: {
      ...(d.city !== undefined && { buyerCity: text(d.city, 80) }),
      ...(d.email !== undefined && { buyerEmail: email }),
      ...(d.altPhone !== undefined && { buyerAltPhone: altPhone }),
      ...(d.visit !== undefined && { visitPreference: text(d.visit, 120) }),
      ...(d.latitude !== undefined && { buyerLatitude: coord(d.latitude, 90) }),
      ...(d.longitude !== undefined && { buyerLongitude: coord(d.longitude, 180) }),
    },
  });
}

/** A Google Maps link for a property: its pin when we have one, otherwise a search for the address. */
export const mapsLink = (lat: number | null | undefined, lng: number | null | undefined, address?: string | null) =>
  lat != null && lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
    : address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
      : null;
