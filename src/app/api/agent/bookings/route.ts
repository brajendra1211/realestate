import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { prisma } from "@/lib/prisma";
import { BookingError, bookingOrigin, createBooking, mapsLink } from "@/lib/booking";
import { generateQrDataUrl } from "@/lib/qr";
import { bookingReason } from "@/lib/statusReason";

// The partner's booking history (all token-money bookings made through them) and "book this property for a buyer".
export async function GET() {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const rows = await prisma.propertyBooking.findMany({
    where: { agentId: g.agent.id },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { agentListing: { select: { title: true, slug: true, exactAddress: true, masterProperty: { select: { latitude: true, longitude: true, city: true, locality: true } } } } },
  });
  const origin = await bookingOrigin();
  return NextResponse.json({
    bookings: rows.map((b) => ({
      id: b.id,
      token: b.token,
      bookingUrl: `${origin}/book/${b.token}`,
      title: b.agentListing.title,
      slug: b.agentListing.slug,
      buyerName: b.buyerName,
      buyerPhone: b.buyerPhone,
      amount: b.amount,
      percent: b.percent,
      status: b.status,
      statusReason: bookingReason(b),
      selfBooked: b.selfBooked,
      agentShare: b.agentShare,
      companyShare: b.companyShare,
      propertyAddress: b.agentListing.exactAddress,
      propertyArea: [b.agentListing.masterProperty.locality, b.agentListing.masterProperty.city].filter(Boolean).join(", "),
      propertyMapUrl: mapsLink(b.agentListing.masterProperty.latitude, b.agentListing.masterProperty.longitude, b.agentListing.exactAddress),
      buyerCity: b.buyerCity,
      buyerEmail: b.buyerEmail,
      buyerAltPhone: b.buyerAltPhone,
      visitPreference: b.visitPreference,
      buyerMapUrl: b.buyerLatitude != null && b.buyerLongitude != null ? mapsLink(b.buyerLatitude, b.buyerLongitude) : null,
      paidAt: b.paidAt,
      createdAt: b.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const body = await request.json().catch(() => null);
  try {
    const { booking, url, sent } = await createBooking({
      agentId: g.agent.id,
      agentListingId: String(body?.agentListingId ?? ""),
      buyerName: String(body?.buyerName ?? ""),
      buyerPhone: String(body?.buyerPhone ?? ""),
    });
    return NextResponse.json({ id: booking.id, amount: booking.amount, url, whatsappSent: sent, qr: await generateQrDataUrl(url) });
  } catch (e) {
    if (e instanceof BookingError) return fail(e);
    throw e;
  }
}
