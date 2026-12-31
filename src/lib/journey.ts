import { prisma } from "@/lib/prisma";
import { buyerHasPaidAccess } from "@/lib/access";
import { partnerOfBuyer } from "@/lib/buyerInterest";
import { formatINR, PROPERTY_TYPE_LABELS } from "@/lib/format";
import { buyerSteps, ownerSteps, type Step } from "@/lib/journeySteps";
import { advanceListingRequests, getListingFee, isHeldForMorning, parseOwnerDetails, radiusLabel, REQUEST_STATUS_LABEL } from "@/lib/listingRequest";
import { ownerPayment } from "@/lib/planSummary";
import { QUIET_HELD_TEXT } from "@/lib/quietHours";
import { listingStatus } from "@/lib/statusReason";
import type { DetailRow } from "@/lib/requirementRows";
import type { Prisma } from "@/generated/prisma";

/**
 * Where a person's properties stand: every property an owner listed, and every property a buyer asked about, with its
 * details, the channel partner on it and the steps so far. The owner's and buyer's own pages, the app and the admin's
 * page of that person all show this, so everybody sees the same.
 */
export type JourneyPartner = { name: string; code: string | null; shopName: string | null; phone: string | null; since: Date | null };

const partnerFields = { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } satisfies Prisma.AgentProfileSelect;
type PartnerRow = Prisma.AgentProfileGetPayload<{ select: typeof partnerFields }>;
const partnerInfo = (a: PartnerRow, since: Date | null): JourneyPartner => ({ name: a.user.name, code: a.agentCode, shopName: a.shopName, phone: a.user.phone, since });

const visitTime = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const filled = (rows: [string, string | null | undefined | false][]) => rows.filter((r): r is DetailRow => !!r[1]);
const sqft = (n: number | null | undefined) => (n ? `${n.toLocaleString("en-IN")} sq ft` : null);
const typeLabel = (type: string | null | undefined) => (type ? (PROPERTY_TYPE_LABELS[type] ?? type) : null);
const place = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

const NEXT_LINE: Record<string, string> = {
  PENDING_PAYMENT: "Ring the buzzer: a partner visits and verifies your property first.",
  DETAILS_PENDING: "Add your property details so a partner can verify it.",
  ADMIN_DESK: "Our team will call you and take your property details and documents.",
  SUBMITTED: "Our team is checking it and will list it.",
};

export const ownerProperties = (userId: string) => ownerJourney({ userId });
/** One request, for its own tracking page. */
export const ownerProperty = async (id: string) => (await ownerJourney({ id })).at(0);

async function ownerJourney(where: { userId: string } | { id: string }) {
  await advanceListingRequests().catch(() => 0); // keeps the 5/10/15 km and 48 h timers moving
  const [rows, { fee }] = await Promise.all([
    prisma.listingRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        acceptedAgent: { select: partnerFields },
        agentListing: {
          include: {
            agent: { select: partnerFields },
            images: { orderBy: { order: "asc" }, take: 1, select: { url: true } },
            attachedAgents: { orderBy: { createdAt: "asc" }, select: { agent: { select: partnerFields } } },
            masterProperty: { select: { masterId: true, _count: { select: { visitAppointments: { where: { status: { not: "CANCELLED" } } } } } } },
          },
        },
      },
    }),
    getListingFee(),
  ]);
  const asked = await prisma.buyerInterest.groupBy({
    by: ["agentListingId", "buyerId"],
    where: { requesterRole: "BUYER", agentListingId: { in: rows.flatMap((r) => r.agentListingId ?? []) } },
  });

  return rows.map((r) => {
    const l = r.agentListing;
    // Until the fee is paid the details the partner filled in are only on the request.
    const d = l ? null : parseOwnerDetails(r);
    const sell = r.purpose === "SELL";
    const found = l?.agent ?? r.acceptedAgent;
    const partner = found && r.status !== "CANCELLED" ? partnerInfo(found, r.acceptedAt) : null;
    const others = (l?.attachedAgents ?? []).map((a) => a.agent).filter((a) => a.agentCode !== partner?.code);
    const price = l?.price ?? d?.price;
    const buyers = asked.filter((a) => a.agentListingId === r.agentListingId).length;
    const visits = l?.masterProperty._count.visitAppointments ?? 0;
    const month = sell ? "" : " / month";
    const now =
      r.status === "SEARCHING"
        ? isHeldForMorning(r)
          ? QUIET_HELD_TEXT
          : `Ringing ${r.buzzRadiusKm > 1 && r.buzzRadiusKm < 9999 ? `partners within ${radiusLabel(r.buzzRadiusKm)}` : r.buzzRadiusKm ? radiusLabel(r.buzzRadiusKm) : "partners near you"}. Rung ${r.buzzCount} time${r.buzzCount === 1 ? "" : "s"} so far.`
        : r.status === "AWAITING_PAYMENT"
          ? `Pay ${formatINR(fee)} to list it for 30 days.`
          : (NEXT_LINE[r.status] ?? `${partner?.name ?? "Your partner"} will call you, visit the property, add the details and ask you for an OTP.`);
    return {
      request: r,
      title: l?.title ?? d?.title ?? ([r.bhk ? `${r.bhk} BHK` : null, typeLabel(r.propertyType) ?? "Property", r.locality ? `in ${r.locality}` : null].filter(Boolean).join(" ")),
      image: l?.images[0]?.url ?? d?.images[0] ?? null,
      statusLabel:
        l?.approvalStatus === "PENDING"
          ? "Paid. Our team is checking it and will list it"
          : l?.approvalStatus === "REJECTED"
            ? l.statusNote
              ? `Not listed. Reason: ${l.statusNote}`
              : "Not listed. Our team will contact you"
            : l
              ? listingStatus(l).label
              : REQUEST_STATUS_LABEL[r.status],
      payment: ownerPayment(r, fee),
      partner,
      details: filled([
        ["For", sell ? "Sale" : "Rent"],
        ["Property type", typeLabel(l?.propertyType ?? d?.propertyType ?? r.propertyType)],
        ["Society", l?.societyName ?? d?.societyName ?? r.societyName],
        ["Bedrooms", (l?.bedrooms ?? d?.bedrooms ?? r.bhk)?.toString()],
        ["Size", sqft(l?.areaSqft ?? d?.areaSqft ?? r.areaSqft) ?? r.landSize],
        [sell ? "Price" : "Rent", price ? formatINR(price) + month : null],
        [sell ? "Expected price" : "Expected rent", r.expectedPrice && r.expectedPrice !== price ? formatINR(r.expectedPrice) + month : null],
        ["Address", l?.exactAddress ?? d?.exactAddress ?? place(r.locality, r.city)],
        ["People who viewed it", l && String(l.viewCount)],
        ["Buyers who asked", l && String(buyers)],
        ["Visits fixed", l && String(visits)],
        ["Booking", l?.isBooked && `Booked${l.bookedAt ? ` on ${visitTime(l.bookedAt)}` : ""}`],
        ["Other partners on it", others.map((a) => `${a.user.name}${a.agentCode ? ` (${a.agentCode})` : ""}`).join(", ")],
      ]),
      steps: ownerSteps({ ...r, hasPartner: !!partner, listing: l }, now),
    };
  });
}
export type OwnerProperty = Awaited<ReturnType<typeof ownerProperties>>[number];

export async function buyerJourney(buyerId: string) {
  const [current, paid, interests, unlocks, bookings, visits, siteVisits] = await Promise.all([
    partnerOfBuyer(buyerId),
    buyerHasPaidAccess(buyerId),
    prisma.buyerInterest.findMany({
      where: { buyerId, requesterRole: "BUYER" },
      orderBy: { createdAt: "desc" },
      include: { acceptances: { orderBy: { acceptedAt: "desc" }, select: { acceptedAt: true, agent: { select: partnerFields } } } },
    }),
    prisma.propertyUnlock.findMany({ where: { buyerId }, include: { assignedAgent: { select: partnerFields } } }),
    prisma.propertyBooking.findMany({ where: { buyerId, status: "PAID" }, orderBy: { createdAt: "desc" }, include: { agent: { select: partnerFields } } }),
    prisma.visitAppointment.findMany({ where: { buyerId, status: { in: ["SCHEDULED", "COMPLETED"] }, masterPropertyId: { not: null } }, orderBy: { scheduledAt: "desc" } }),
    prisma.directPropertyVisit.findMany({ where: { buyerId, otpVerified: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const known = [...interests, ...unlocks, ...bookings, ...siteVisits].map((x) => x.agentListingId);
  const listings = await prisma.agentListing.findMany({
    where: { OR: [{ id: { in: known } }, { masterPropertyId: { in: visits.flatMap((v) => v.masterPropertyId ?? []) } }] },
    include: { images: { orderBy: { order: "asc" }, take: 1, select: { url: true } }, masterProperty: { select: { masterId: true, city: true, locality: true } } },
  });

  const properties = listings
    // The same home can be listed by several partners: a visit counts for the one this buyer opened, or the visited partner's.
    .filter((l) => known.includes(l.id) || visits.some((v) => v.masterPropertyId === l.masterPropertyId && v.agentId === l.agentId))
    .map((l) => {
      const mine = <T extends { agentListingId: string }>(rows: T[]) => rows.find((x) => x.agentListingId === l.id);
      const [interest, unlock, booking, site] = [mine(interests), mine(unlocks), mine(bookings), mine(siteVisits)];
      const meeting = visits.find((v) => v.masterPropertyId === l.masterPropertyId);
      const took = interest?.status !== "CLOSED" ? interest?.acceptances[0] : undefined;
      // One buyer, one partner: the current partner helps with every property; a booked one stays with whoever booked it.
      const partner: JourneyPartner | null = booking
        ? partnerInfo(booking.agent, took?.acceptedAt ?? null)
        : current?.partner
          ? { name: current.partner.name, code: current.partner.code, shopName: null, phone: current.partner.phone, since: current.partner.since }
          : unlock?.assignedAgent
            ? partnerInfo(unlock.assignedAgent, unlock.createdAt)
            : null;
      const askedAt = new Date(Math.min(...[interest?.createdAt, unlock?.createdAt, booking?.createdAt, site?.createdAt, meeting?.createdAt].flatMap((x) => (x ? [x.getTime()] : []))));
      const over = l.isDelisted || l.approvalStatus !== "APPROVED";
      const taken = l.isBooked && !booking;
      const visit = site ? { at: site.otpVerifiedAt ?? site.createdAt, done: true } : meeting ? { at: meeting.scheduledAt, done: meeting.status === "COMPLETED" } : null;
      const steps = buyerSteps({
        askedAt,
        partner,
        visit,
        bookedAt: booking ? (booking.paidAt ?? booking.createdAt) : null,
        gone: over || taken,
        ringing: interest?.status === "OPEN",
        fmt: visitTime,
      });
      return {
        id: l.id,
        slug: over ? null : l.slug,
        title: l.title,
        image: l.images[0]?.url ?? null,
        code: l.masterProperty.masterId,
        statusLabel: booking ? "Booked" : taken ? "Booked by someone else" : over ? "Not available any more" : steps.filter((s) => s.done).at(-1)!.label,
        askedAt,
        partner,
        details: filled([
          ["For", l.listingType === "RENT" ? "Rent" : "Sale"],
          ["Property type", typeLabel(l.propertyType)],
          ["Bedrooms", l.bedrooms?.toString()],
          ["Size", sqft(l.areaSqft)],
          [l.listingType === "RENT" ? "Rent" : "Price", formatINR(l.price) + (l.listingType === "RENT" ? " / month" : "")],
          // The full address is part of what the buyer pays for.
          ["Address", paid || unlock ? l.exactAddress : place(l.masterProperty.locality, l.masterProperty.city)],
          ["Booking amount paid", booking && formatINR(booking.amount)],
        ]),
        steps,
      };
    })
    .sort((a, b) => b.askedAt.getTime() - a.askedAt.getTime());
  return { current, properties };
}
export type BuyerProperty = Awaited<ReturnType<typeof buyerJourney>>["properties"][number];

/** For the app: dates as text it can read, and only the steps' own fields. */
export const stepsJson = (steps: Step[]) => steps.map((s) => ({ label: s.label, done: s.done, at: s.at?.toISOString() ?? null, text: s.text ?? null }));
