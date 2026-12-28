import { prisma } from "@/lib/prisma";
import { listingStatus } from "@/lib/statusReason";

export type ListingBrief = {
  title: string;
  slug: string;
  masterPropertyId: string;
  locality: string | null;
  city: string | null;
  price: number;
  listingType: string;
  propertyType: string;
  bedrooms: number | null;
  areaSqft: number | null;
  photo: string | null;
  approved: boolean;
  /** Buyers can see it and nobody has booked it. */
  live: boolean;
  /** "Live", "Booked", "Ended", ... */
  statusLabel: string;
  /** Whose listing this is, from the viewing partner's side. */
  listedBy: "YOURS" | "PARTNER" | "ADMIN";
  listedByLabel: string;
};

/** What a partner needs to see when a buyer rings or a buzz arrives: which property, where, and whose listing it is. */
export async function listingBriefFor(agentListingId: string, viewerAgentId: string | null): Promise<ListingBrief | null> {
  return (await listingBriefsFor([agentListingId], viewerAgentId)).get(agentListingId) ?? null;
}

/** The same for many listings at once, by listing id. A deleted listing is missing from the map. */
export async function listingBriefsFor(agentListingIds: string[], viewerAgentId: string | null): Promise<Map<string, ListingBrief>> {
  const listings = await prisma.agentListing.findMany({
    where: { id: { in: agentListingIds } },
    select: {
      id: true,
      title: true,
      slug: true,
      masterPropertyId: true,
      price: true,
      listingType: true,
      propertyType: true,
      bedrooms: true,
      areaSqft: true,
      agentId: true,
      selfListed: true,
      approvalStatus: true,
      isDelisted: true,
      listingExpiresAt: true,
      statusNote: true,
      isBooked: true,
      images: { take: 1, orderBy: { order: "asc" }, select: { url: true } },
      masterProperty: { select: { city: true, locality: true } },
      agent: { select: { agentCode: true, shopName: true, user: { select: { name: true } } } },
    },
  });
  return new Map(
    listings.map((l) => {
      let listedBy: ListingBrief["listedBy"];
      let listedByLabel: string;
      if (!l.agentId) {
        listedBy = "ADMIN";
        listedByLabel = "Company (admin) listing";
      } else if (l.agentId === viewerAgentId) {
        listedBy = "YOURS";
        listedByLabel = "Your own listing";
      } else {
        listedBy = "PARTNER";
        const who = l.agent?.shopName || l.agent?.user.name || l.agent?.agentCode || "another partner";
        listedByLabel = `Listed by channel partner ${who}`;
      }
      const status = listingStatus(l).label;
      return [
        l.id,
        {
          title: l.title,
          slug: l.slug,
          masterPropertyId: l.masterPropertyId,
          locality: l.masterProperty?.locality ?? null,
          city: l.masterProperty?.city ?? null,
          price: l.price,
          listingType: l.listingType,
          propertyType: l.propertyType,
          bedrooms: l.bedrooms ?? null,
          areaSqft: l.areaSqft,
          photo: l.images[0]?.url ?? null,
          approved: l.approvalStatus === "APPROVED",
          live: status === "Live" || status === "Ending soon",
          statusLabel: status,
          listedBy,
          listedByLabel,
        },
      ];
    }),
  );
}

export const briefWhere = (b: Pick<ListingBrief, "locality" | "city">) => [b.locality, b.city].filter(Boolean).join(", ");
