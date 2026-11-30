import { prisma } from "@/lib/prisma";

// Counts one more person looking at a listing (the eye number the owner sees). The owner and the listing's own partner
// don't count, and a failure here must never break the page. A raw UPDATE keeps `updatedAt` (used for ordering) untouched.
export async function recordListingView(listingId: string, viewerUserId?: string | null): Promise<void> {
  try {
    if (viewerUserId) {
      const own = await prisma.agentListing.findFirst({
        where: { id: listingId, OR: [{ agent: { userId: viewerUserId } }, { listingRequest: { userId: viewerUserId } }] },
        select: { id: true },
      });
      if (own) return;
    }
    await prisma.$executeRaw`UPDATE AgentListing SET viewCount = viewCount + 1 WHERE id = ${listingId}`;
  } catch {
    // never block the listing on a counter
  }
}
