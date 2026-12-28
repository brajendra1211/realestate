import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";
import { buyersWithPaidAccess } from "@/lib/access";
import { meetingTime } from "@/lib/appointment";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { briefWhere, listingBriefsFor } from "@/lib/listingBrief";
import { requirementRows, type DetailRow } from "@/lib/requirementRows";

/**
 * The buyers this partner accepted, with everything the partner may know: the contact, the property they asked about,
 * how the enquiry went, and the buyer's own requirement. Only the name, phone numbers and enquiry details are shared
 * (that is what the privacy policy promises), so no email or home address.
 */
export async function acceptedBuyersFor(agentProfileId: string) {
  const mine = await prisma.buyerInterestAcceptance.findMany({
    where: { agentId: agentProfileId },
    orderBy: { acceptedAt: "desc" },
    take: 50,
    include: { interest: true },
  });
  const buyerIds = [...new Set(mine.map((m) => m.interest.buyerId))];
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

  return mine.map((m) => {
    const i = m.interest;
    const buyer = buyers.find((b) => b.id === i.buyerId);
    const brief = briefs.get(i.agentListingId);
    const fromOwner = i.requesterRole === "OWNER";
    const type = brief?.propertyType ?? i.propertyType;
    const bedrooms = brief?.bedrooms ?? i.bedrooms;
    const rent = (brief?.listingType ?? i.listingType) === "RENT";
    const visit = visits.find((v) => v.buyerId === i.buyerId && (!v.masterPropertyId || v.masterPropertyId === brief?.masterPropertyId));
    // Staff can post a requirement for a client from their own account; that one is not this buyer's.
    const need = requirements.find((r) => r.buyerId === i.buyerId && (r.requirementDetails as { source?: string }).source !== "COMPANY");

    const rows: DetailRow[] = [["Asked on", meetingTime(i.createdAt)]];
    if (i.rebuzzCount > 0) rows.push(["Rang the buzzer", `${i.rebuzzCount + 1} times`]);
    rows.push(["You accepted on", meetingTime(m.acceptedAt)]);
    if (visit) rows.push(["Visit", `${meetingTime(visit.scheduledAt)} (${visit.status.replace(/_/g, " ").toLowerCase()})`]);
    if (!fromOwner) rows.push(["Buyer's payment", paid.has(i.buyerId) ? "Paid. Can open every property in full" : "Not paid yet"]);
    if (!brief?.live) rows.push(["Listing status", brief?.statusLabel ?? "Removed"]);

    return {
      id: m.id,
      interestId: m.interestId,
      fromOwner,
      buyerName: buyer?.name ?? "Buyer",
      buyerPhone: buyer?.phone ?? null,
      buyerWhatsapp: buyer?.identity?.whatsappNumber || buyer?.phone || null,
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
      needs: need ? requirementRows(need) : [],
    };
  });
}

export type AcceptedBuyer = Awaited<ReturnType<typeof acceptedBuyersFor>>[number];
