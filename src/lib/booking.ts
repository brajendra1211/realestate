import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { sendWhatsAppText, isWhatsAppConfigured } from "@/lib/whatsapp";
import { createRazorpayOrder, isRazorpayConfigured, verifyPaidOrder } from "@/lib/razorpay";
import { normalizePhone, isValidMobile } from "@/lib/validators";

/** Rent: the booking (token) amount is this share of the monthly rent, but never more than TOKEN_MAX. */
export const BOOKING_PERCENT = 10;
/** Sale: the booking (token) amount is this fixed sum. Rent: the most it can ever be (a rent above ₹5,00,000). */
export const SALE_TOKEN = 50000;

export class BookingError extends Error {}

export const bookingAmount = (price: number, listingType: string) =>
  listingType === "SALE" ? SALE_TOKEN : Math.min(SALE_TOKEN, Math.max(1, Math.round((price * BOOKING_PERCENT) / 100)));

/** The share to show next to the amount: 0 means a fixed sum (a sale, or a rent so high that the cap applies). */
export const bookingPercent = (price: number, listingType: string) =>
  listingType === "SALE" || (price * BOOKING_PERCENT) / 100 > SALE_TOKEN ? 0 : BOOKING_PERCENT;

export async function bookingOrigin() {
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || process.env.AUTH_URL || "https://pronesto.in").replace(/\/$/, "");
}

/** The partner starts a booking for one of their properties and (if WhatsApp is set up) sends the buyer the pay link. */
export async function createBooking(input: { agentId: string; agentListingId: string; buyerName: string; buyerPhone: string }) {
  const name = input.buyerName.trim();
  const phone = normalizePhone(input.buyerPhone);
  if (name.length < 2) throw new BookingError("Enter the buyer's name.");
  if (!isValidMobile(phone)) throw new BookingError("Enter the buyer's 10-digit mobile number.");

  const listing = await prisma.agentListing.findUnique({
    where: { id: input.agentListingId },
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
    include: { agentListing: { select: { title: true } }, agent: { include: { user: { select: { phone: true, email: true } } } } },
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

  const [paid] = await prisma.$transaction([
    prisma.propertyBooking.update({
      where: { id: booking.id },
      data: { status: "PAID", paidAt: new Date(), razorpayOrderId: ids.orderId, razorpayPaymentId: ids.paymentId },
    }),
    prisma.agentListing.update({ where: { id: booking.agentListingId }, data: { isBooked: true, bookedAt: new Date() } }),
  ]);
  await notifyUser(
    booking.agent.user,
    `Payment received: ${booking.buyerName} (${booking.buyerPhone}) paid ₹${booking.amount.toLocaleString("en-IN")} and booked "${booking.agentListing.title}". The property is now marked Booked.`
  ).catch(() => {});
  return paid;
}

/** Admin only: cancels or refunds a booking and frees the property again. */
export async function releaseBooking(bookingId: string, status: "CANCELLED" | "REFUNDED") {
  const b = await prisma.propertyBooking.findUnique({ where: { id: bookingId } });
  if (!b) throw new BookingError("Booking not found.");
  await prisma.$transaction([
    prisma.propertyBooking.update({ where: { id: b.id }, data: { status } }),
    ...(b.status === "PAID" ? [prisma.agentListing.update({ where: { id: b.agentListingId }, data: { isBooked: false, bookedAt: null } })] : []),
  ]);
}


/** What the buyer tells us on the booking page (city, email, when they can visit, optionally where they are). */
export async function saveBuyerDetails(
  token: string,
  d: { city?: unknown; email?: unknown; visit?: unknown; latitude?: unknown; longitude?: unknown }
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
  const coord = (v: unknown, lim: number) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim ? v : null);
  await prisma.propertyBooking.update({
    where: { id: b.id },
    data: {
      buyerCity: text(d.city, 80),
      buyerEmail: email,
      visitPreference: text(d.visit, 120),
      buyerLatitude: coord(d.latitude, 90),
      buyerLongitude: coord(d.longitude, 180),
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
