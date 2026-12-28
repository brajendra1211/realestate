import { prisma } from "@/lib/prisma";

/**
 * A buyer who has paid once (a listing unlock or a partner-shop unlock) can open every
 * listing and every partner shop in full — they do not pay again.
 */
export async function buyerHasPaidAccess(buyerId: string): Promise<boolean> {
  return (await buyersWithPaidAccess([buyerId])).has(buyerId);
}

/** The same for many buyers: the ids of those who have paid. */
export async function buyersWithPaidAccess(buyerIds: string[]): Promise<Set<string>> {
  const query = { where: { buyerId: { in: buyerIds }, amount: { gt: 0 } }, distinct: ["buyerId" as const], select: { buyerId: true } };
  const [unlocks, shops] = await Promise.all([prisma.propertyUnlock.findMany(query), prisma.agentShopUnlock.findMany(query)]);
  return new Set([...unlocks, ...shops].flatMap((r) => r.buyerId ?? []));
}

/** True when this signed-in owner is the one who listed this property (their own plan already covers it). */
export async function ownerOwnsListing(ownerUserId: string, agentListingId: string): Promise<boolean> {
  const request = await prisma.listingRequest.findFirst({
    where: { userId: ownerUserId, agentListingId },
    select: { id: true },
  });
  return Boolean(request);
}

/** Whether the signed-in user may see the full details (address, partner contact) of a listing without paying. */
export async function canSeeFullListing(user: { id: string; role: string } | undefined | null, agentListingId: string) {
  if (!user) return false;
  if (user.role === "OWNER") return ownerOwnsListing(user.id, agentListingId);
  if (user.role === "BUYER") {
    if (await ownerOwnsListing(user.id, agentListingId)) return true;
    const own = await prisma.propertyUnlock.findUnique({
      where: { agentListingId_buyerId: { agentListingId, buyerId: user.id } },
      select: { id: true },
    });
    return Boolean(own) || (await buyerHasPaidAccess(user.id));
  }
  return false;
}

/** A listing that is not approved yet is visible only to the admin team, its partner and its owner. */
export async function canViewListing(
  user: { id: string; role: string } | undefined | null,
  listing: { id: string; approvalStatus: string; agent: { userId: string } | null },
) {
  if (listing.approvalStatus === "APPROVED") return true;
  if (!user) return false;
  if (user.role === "ADMIN" || user.role === "SUBADMIN" || listing.agent?.userId === user.id) return true;
  return !!(await prisma.listingRequest.findFirst({ where: { agentListingId: listing.id, userId: user.id }, select: { id: true } }));
}
