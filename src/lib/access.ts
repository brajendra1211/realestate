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
  if (user.role === "AGENT") return partnerCanSeeFullListing(user.id, agentListingId);
  return false;
}

/** A partner sees a property they list, one they are attached to, one they paid to open, and one that has no partner. */
async function partnerCanSeeFullListing(userId: string, agentListingId: string) {
  const [me, listing] = await Promise.all([
    prisma.agentProfile.findUnique({ where: { userId }, select: { id: true, status: true, primeStatus: true } }),
    prisma.agentListing.findUnique({ where: { id: agentListingId }, select: { agentId: true, attachedAgents: { select: { agentId: true } } } }),
  ]);
  if (!me || !listing) return false;
  if (listing.agentId === me.id || listing.attachedAgents.some((a) => a.agentId === me.id)) return true;
  if (!listing.agentId && listing.attachedAgents.length === 0) return me.status === "APPROVED" && me.primeStatus;
  return Boolean(
    await prisma.partnerListingUnlock.findUnique({ where: { agentId_agentListingId: { agentId: me.id, agentListingId } }, select: { id: true } }),
  );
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
