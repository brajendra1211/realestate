// Run: npx tsx scripts/check-listing-edit.ts (needs the local database; its own rows are removed at the end)
// A partner changes their own listing: the details change, and its status, plan, place and photo rooms stay.
import "dotenv/config";
import assert from "node:assert/strict";

assert.match(process.env.DATABASE_URL ?? "", /@(localhost|127\.0\.0\.1)[:/]/, "only for a local database");

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { getListingsForAgent, ownerMessage, shareInfo, updateAgentListing } = await import("../src/lib/listing");
  const tag = `zzedit${Date.now()}`;
  const partner = (name: string) =>
    prisma.user.create({ data: { name, role: "AGENT", agentProfile: { create: { agentCode: `${tag}-${name}`, status: "APPROVED", primeStatus: true } } }, select: { id: true, agentProfile: { select: { id: true } } } });
  const [mine, other] = await Promise.all([partner("Mine"), partner("Other")]);
  const agentId = mine.agentProfile!.id;
  const master = await prisma.masterProperty.create({ data: { masterId: `${tag}-P1`, city: tag, latitude: 28.6, longitude: 77.3 } });
  try {
    const { id } = await prisma.agentListing.create({
      data: {
        masterPropertyId: master.id, agentId, approvalStatus: "PENDING", slug: tag, title: "Old", description: "Old", listingType: "RENT", propertyType: "APARTMENT", bedrooms: 2, floorNumber: 4, superAreaSqft: 1300,
        price: 20000, exactAddress: "Flat 1", amenities: "Lift, Gym", videoUrl: "https://a\nhttps://b", typeDetails: { pinCode: "201301" },
        images: { create: [{ url: "/a.jpg", category: "KITCHEN", order: 0 }, { url: "/b.jpg", order: 1 }] },
      },
    });
    const form = { title: " New ", description: "New", exactAddress: "Flat 2", price: 25000, bedrooms: 3, images: ["/c.jpg", "/a.jpg"], imageTags: { "/c.jpg": "BEDROOM" } };
    await assert.rejects(updateAgentListing(other.agentProfile!.id, id, form), /not in your listings/);
    await assert.rejects(updateAgentListing(agentId, id, { ...form, price: 0 }), /price/);
    await assert.rejects(updateAgentListing(agentId, id, { ...form, title: " " }), /title/);
    assert.equal((await prisma.agentListingImage.count({ where: { agentListingId: id } })), 2, "a refused change keeps the photos");

    await updateAgentListing(agentId, id, form);
    const [l] = await getListingsForAgent(agentId);
    assert.deepEqual([l.title, l.price, l.bedrooms, l.exactAddress, l.floorNumber, l.typeDetails], ["New", 25000, 3, "Flat 2", null, null], "changed, and an emptied box is emptied");
    assert.deepEqual([l.approvalStatus, l.listingType, l.propertyType, l.slug, l.superAreaSqft, l.amenities, l.videoUrl], ["PENDING", "RENT", "APARTMENT", tag, 1300, "Lift, Gym", "https://a\nhttps://b"], "everything else stays");
    assert.deepEqual(l.images.sort((a, b) => a.order - b.order).map((i) => [i.url, i.category]), [["/c.jpg", "BEDROOM"], ["/a.jpg", "KITCHEN"]]);

    assert.equal(ownerMessage(l), null, "no owner to message");
    const owned = { ...l, listingRequest: { ownerName: "Ravi" } };
    assert.ok(!ownerMessage(owned)!.includes("/listings/"), "no link while buyers cannot open it");
    assert.ok(ownerMessage({ ...owned, approvalStatus: "APPROVED" })!.endsWith(`/listings/${tag}`));

    // Shared with a customer: only while it can be booked, with its exact price.
    const live = { ...l, approvalStatus: "APPROVED", listingExpiresAt: null, price: 27500 };
    const share = shareInfo(live, "CP-1")!;
    assert.equal(share.line, `New - ₹27,500/month, ${tag}`);
    assert.ok(share.base.endsWith("/shop/CP-1?for=all&only=") && share.key.length === 8 && id.endsWith(share.key));
    for (const closed of [{ approvalStatus: "PENDING" }, { isDelisted: true }, { isBooked: true }, { listingExpiresAt: new Date(0) }]) assert.equal(shareInfo({ ...live, ...closed }, "CP-1"), null);

    await prisma.agentListing.update({ where: { id }, data: { isBooked: true } });
    await assert.rejects(updateAgentListing(agentId, id, form), /booked/);
    console.log("listing edit ok");
  } finally {
    await prisma.masterProperty.delete({ where: { id: master.id } });
    await prisma.user.deleteMany({ where: { id: { in: [mine.id, other.id] } } });
    await prisma.$disconnect();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
