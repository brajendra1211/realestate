import { prisma } from "@/lib/prisma";

type Entry = { agentId: string; type: string; refId: string | null; note: string | null; createdAt: Date };

/** Where a wallet credit came from: who paid, and for which property. Null when it is not known. */
export type EarningSource = { payer: string | null; property: string | null; propertyCode: string | null };

const MINUTE = 60_000;

/** The row saved together with the credit: the closest one in time, within a minute. */
export function savedWith<T extends { createdAt: Date }>(rows: T[], at: Date): T | undefined {
  const gap = (r: T) => Math.abs(r.createdAt.getTime() - at.getTime());
  return rows.filter((r) => gap(r) <= MINUTE).sort((a, b) => gap(a) - gap(b))[0];
}

const withCode = (name: string, code: string | null) => (code ? `${name} (${code})` : name);

/** Adds the source to each credit of one partner. refId points to a different table for each kind, so all are asked. */
export async function withEarningSource<T extends Entry>(entries: T[]): Promise<(T & EarningSource)[]> {
  const ids = [...new Set(entries.flatMap((e) => e.refId ?? []))];
  // The share of a new listing's fee is saved without a refId, in the same moment as the listing itself.
  const isNewListing = (e: Entry) => !e.refId && ["GOLD_SPLIT", "UNLOCK_SPLIT"].includes(e.type) && !e.note?.startsWith("Manual credit");
  const newListingOf = entries.find(isNewListing)?.agentId;
  if (!ids.length && !newListingOf) return entries.map((e) => ({ ...e, payer: null, property: null, propertyCode: null }));

  const property = { title: true, masterProperty: { select: { masterId: true } } } as const;
  const where = { id: { in: ids } };
  const [listings, unlocks, shops, bookings, dispatches, partners, referrals, deals, rented] = await Promise.all([
    prisma.agentListing.findMany({
      where: { OR: [where, ...(newListingOf ? [{ agentId: newListingOf }] : [])] },
      select: { id: true, createdAt: true, ...property, listingRequest: { select: { ownerName: true } }, goldPurchase: { select: { buyer: { select: { name: true } } } } },
    }),
    prisma.propertyUnlock.findMany({ where: { agentListingId: { in: ids } }, select: { agentListingId: true, createdAt: true, buyer: { select: { name: true } } } }),
    prisma.agentShopUnlock.findMany({ where, select: { id: true, customerPhone: true, buyer: { select: { name: true } } } }),
    prisma.propertyBooking.findMany({ where, select: { id: true, buyerName: true, agentListing: { select: property } } }),
    prisma.dispatchRequest.findMany({ where, select: { id: true, buyer: { select: { name: true } } } }),
    prisma.agentProfile.findMany({ where, select: { id: true, agentCode: true, user: { select: { name: true } } } }),
    prisma.investorProfile.findMany({ where, select: { id: true, investorCode: true, user: { select: { name: true } } } }),
    prisma.deal.findMany({ where, select: { id: true, propertyTitle: true } }),
    prisma.property.findMany({ where, select: { id: true, title: true } }),
  ]);

  const source = (e: T): Partial<EarningSource> => {
    const is = (r: { id: string }) => r.id === e.refId;
    const listing = e.refId ? listings.find(is) : isNewListing(e) ? savedWith(listings, e.createdAt) : undefined;
    if (listing) {
      const buyer = e.type === "UNLOCK_SPLIT" && e.refId;
      return {
        payer: buyer
          ? savedWith(unlocks.filter((u) => u.agentListingId === e.refId), e.createdAt)?.buyer.name
          : (listing.goldPurchase?.buyer.name ?? listing.listingRequest?.ownerName),
        property: listing.title,
        propertyCode: listing.masterProperty.masterId,
      };
    }
    const booking = bookings.find(is);
    if (booking) return { payer: booking.buyerName, property: booking.agentListing.title, propertyCode: booking.agentListing.masterProperty.masterId };
    const shop = shops.find(is);
    if (shop) return { payer: shop.buyer?.name ?? shop.customerPhone };
    const partner = partners.find(is);
    if (partner) return { payer: withCode(partner.user.name, partner.agentCode) };
    const referral = referrals.find(is);
    if (referral) return { payer: withCode(referral.user.name, referral.investorCode) };
    return { payer: dispatches.find(is)?.buyer.name, property: deals.find(is)?.propertyTitle ?? rented.find(is)?.title };
  };
  return entries.map((e) => {
    const s = source(e);
    return { ...e, payer: s.payer || null, property: s.property ?? null, propertyCode: s.propertyCode ?? null };
  });
}
