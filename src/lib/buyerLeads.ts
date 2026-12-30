import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { buyersWithPaidAccess } from "@/lib/access";
import { meetingTime } from "@/lib/appointment";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { briefWhere, listingBriefsFor } from "@/lib/listingBrief";
import { requirementRows, type DetailRow } from "@/lib/requirementRows";

/**
 * This partner's buyers (they accepted the buzzer, or the buyer paid on their QR code) with everything the partner may
 * know: the contact, the property they asked about, how the enquiry went, and the buyer's own requirement. Only the name, phone numbers and enquiry details are shared
 * (that is what the privacy policy promises), so no email or home address.
 */
export async function acceptedBuyersFor(agentProfileId: string) {
  const [accepted, scans, left] = await Promise.all([
    prisma.buyerInterestAcceptance.findMany({ where: { agentId: agentProfileId }, orderBy: { acceptedAt: "desc" }, take: 50, include: { interest: true } }),
    prisma.agentShopUnlock.findMany({
      where: { agentId: agentProfileId, buyer: { role: "BUYER" } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, createdAt: true, buyerId: true },
    }),
    prisma.partnerChange.findMany({ where: { agentId: agentProfileId, kind: "PROPERTY" }, select: { requestId: true, createdAt: true } }),
  ]);
  // A buyer who changed to another partner is not this partner's any more.
  const gone = (buyerId: string, since: Date) => left.some((c) => c.requestId === buyerId && c.createdAt >= since);
  const mine = accepted.filter((m) => m.interest.status !== "CLOSED" || !gone(m.interest.buyerId, m.acceptedAt));
  const scanIds = scans.flatMap((s) => s.buyerId ?? []);
  const later = await prisma.buyerInterestAcceptance.findMany({
    where: { interest: { buyerId: { in: scanIds }, requesterRole: "BUYER", status: { not: "CLOSED" } } },
    select: { acceptedAt: true, interest: { select: { buyerId: true } } },
  });
  const byQr = scans.flatMap(({ id, buyerId, createdAt }) =>
    buyerId && !gone(buyerId, createdAt) && !mine.some((m) => m.interest.buyerId === buyerId) && !later.some((l) => l.interest.buyerId === buyerId && l.acceptedAt > createdAt)
      ? [{ id, buyerId, createdAt }]
      : [],
  );
  const buyerIds = [...new Set([...mine.map((m) => m.interest.buyerId), ...byQr.map((s) => s.buyerId)])];
  const [buyers, briefs, paid, visits, requirements] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: buyerIds } }, select: { id: true, name: true, phone: true, identity: { select: { whatsappNumber: true } } } }),
    listingBriefsFor(mine.map((m) => m.interest.agentListingId), agentProfileId),
    buyersWithPaidAccess(buyerIds),
    prisma.visitAppointment.findMany({
      where: { agentId: agentProfileId, buyerId: { in: buyerIds } },
      orderBy: { scheduledAt: "desc" },
      select: { buyerId: true, masterPropertyId: true, scheduledAt: true, status: true },
    }),
    // Not one that another partner has already taken up.
    prisma.dispatchRequest.findMany({
      where: {
        buyerId: { in: buyerIds },
        purpose: { in: ["BUY", "RENT"] },
        requirementDetails: { not: Prisma.DbNull },
        OR: [{ status: "COMPANY", acceptedByAgentId: null }, { status: "MATCHED", acceptedByAgentId: agentProfileId }],
      },
      orderBy: { createdAt: "desc" },
      select: { buyerId: true, purpose: true, propertyType: true, bhk: true, budgetLabel: true, requirementDetails: true },
    }),
  ]);

  const contact = (buyerId: string) => {
    const buyer = buyers.find((b) => b.id === buyerId);
    return { buyerName: buyer?.name ?? "Buyer", buyerPhone: buyer?.phone ?? null, buyerWhatsapp: buyer?.identity?.whatsappNumber || buyer?.phone || null };
  };
  // Staff can post a requirement for a client from their own account; that one is not this buyer's.
  const needsOf = (buyerId: string) => {
    const need = requirements.find((r) => r.buyerId === buyerId && (r.requirementDetails as { source?: string }).source !== "COMPANY");
    return need ? requirementRows(need) : [];
  };
  const visitRow = (v: (typeof visits)[number]): DetailRow => ["Visit", `${meetingTime(v.scheduledAt)} (${v.status.replace(/_/g, " ").toLowerCase()})`];
  const PAID = "Paid. Can open every property in full";

  const qrBuyers = byQr.map((s) => {
    const visit = visits.find((v) => v.buyerId === s.buyerId);
    return {
      id: s.id,
      interestId: null,
      fromOwner: false,
      ...contact(s.buyerId),
      propertyTitle: "Came from your QR code",
      propertyWhere: "",
      propertyKind: "Ask them which property they want to see",
      propertyPrice: null,
      propertyRent: false,
      propertyPhoto: null,
      propertySlug: null,
      listedByLabel: "",
      acceptedAt: s.createdAt.toISOString(),
      rows: [["Paid on your QR code", meetingTime(s.createdAt)], ...(visit ? [visitRow(visit)] : []), ["Buyer's payment", PAID]] as DetailRow[],
      needs: needsOf(s.buyerId),
    };
  });

  const askedBuyers = mine.map((m) => {
    const i = m.interest;
    const brief = briefs.get(i.agentListingId);
    const fromOwner = i.requesterRole === "OWNER";
    const type = brief?.propertyType ?? i.propertyType;
    const bedrooms = brief?.bedrooms ?? i.bedrooms;
    const rent = (brief?.listingType ?? i.listingType) === "RENT";
    const visit = visits.find((v) => v.buyerId === i.buyerId && (!v.masterPropertyId || v.masterPropertyId === brief?.masterPropertyId));

    const rows: DetailRow[] = [["Asked on", meetingTime(i.createdAt)]];
    if (i.rebuzzCount > 0) rows.push(["Rang the buzzer", `${i.rebuzzCount + 1} times`]);
    rows.push(["You accepted on", meetingTime(m.acceptedAt)]);
    if (visit) rows.push(visitRow(visit));
    if (!fromOwner) rows.push(["Buyer's payment", paid.has(i.buyerId) ? PAID : "Not paid yet"]);
    if (!brief?.live) rows.push(["Listing status", brief?.statusLabel ?? "Removed"]);

    return {
      id: m.id,
      interestId: m.interestId,
      fromOwner,
      ...contact(i.buyerId),
      propertyTitle: brief?.title ?? i.listingTitle,
      propertyWhere: brief ? briefWhere(brief) : briefWhere({ locality: i.listingLocality, city: i.listingCity }),
      propertyKind: `${bedrooms ? `${bedrooms} BHK ` : ""}${PROPERTY_TYPE_LABELS[type] ?? type} for ${rent ? "rent" : "sale"}${brief?.areaSqft ? ` · ${brief.areaSqft.toLocaleString("en-IN")} sq ft` : ""}`,
      propertyPrice: brief?.price ?? i.listingPrice,
      propertyRent: rent,
      propertyPhoto: brief?.photo ?? null,
      /** Null when the property page would not open for this partner. */
      propertySlug: brief && (brief.approved || brief.listedBy === "YOURS") ? brief.slug : null,
      listedByLabel: brief?.listedByLabel ?? "",
      acceptedAt: m.acceptedAt.toISOString(),
      rows,
      needs: needsOf(i.buyerId),
    };
  });
  return [...qrBuyers, ...askedBuyers].sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
}

export type AcceptedBuyer = Awaited<ReturnType<typeof acceptedBuyersFor>>[number];
