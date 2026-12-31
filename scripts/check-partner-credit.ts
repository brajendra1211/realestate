// Run: npx tsx scripts/check-partner-credit.ts (needs the local database; its own rows are removed at the end)
// A partner opens another partner's property with one credit, and a new Buy requirement reaches the partners of its city.
import "dotenv/config";
import assert from "node:assert/strict";

assert.match(process.env.DATABASE_URL ?? "", /@(localhost|127\.0\.0\.1)[:/]/, "only for a local database");

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { openWithCredit, searchPartnerProperties } = await import("../src/lib/partnerUnlock");
  const { createBuyRequirement, fulfilRequirement, myRequirements, requirementBoardFor, takenRequirements } = await import("../src/lib/dispatch");
  const tag = `zzcheck${Date.now()}`;
  const told: { room: string; title: string; body: string }[] = [];
  globalThis.__io = { to: (room: string) => ({ emit: (_: string, p: { title: string; body: string }) => told.push({ room, ...p }) }) } as never;

  // No phone and no email, so nobody is messaged for real.
  const partner = (name: string, credits: number) =>
    prisma.user.create({
      data: { name, role: "AGENT", agentProfile: { create: { agentCode: `${tag}-${name}`, status: "APPROVED", primeStatus: true, city: tag, brochureCredits: credits } } },
      select: { id: true, agentProfile: { select: { id: true } } },
    });
  const credits = async (userId: string) => (await prisma.agentProfile.findUniqueOrThrow({ where: { userId } })).brochureCredits;
  const [seller, finder, poor] = await Promise.all([partner("Seller", 0), partner("Finder", 2), partner("Poor", 0)]);
  const buyer = await prisma.user.create({ data: { name: "Amit", role: "BUYER" } });
  const master = await prisma.masterProperty.create({ data: { masterId: `${tag}-P1`, city: tag, locality: "Sector 62", latitude: 28.6, longitude: 77.3 } });

  try {
    const { id } = await prisma.agentListing.create({
      data: { masterPropertyId: master.id, agentId: seller.agentProfile!.id, approvalStatus: "APPROVED", slug: tag, title: "3 BHK near metro", description: "", listingType: "SALE", propertyType: "APARTMENT", bedrooms: 3, price: 9000000, exactAddress: "Flat 12, Tower B" },
    });
    const find = async (who: typeof finder, q: string) => (await searchPartnerProperties(who.agentProfile!.id, { q })).filter((p) => p.id === id);

    assert.equal((await find(seller, tag)).length, 0, "not my own property");
    assert.equal((await find(finder, `${tag} office`)).length, 0, "every word must match");
    const [locked] = await find(finder, `62, ${tag}-p1`);
    assert.equal(locked.kind, "3 BHK Flat");
    assert.deepEqual([locked.partner, locked.address], [null, null], "nothing to call before it is opened");

    await assert.rejects(openWithCredit(poor.id, id), /no credits left/);
    assert.equal((await find(poor, tag))[0].partner, null);

    await Promise.all([1, 2, 3].map(() => openWithCredit(finder.id, id)));
    await openWithCredit(finder.id, id);
    assert.equal(await credits(finder.id), 1, "one credit, however often it is pressed");
    const [open] = await find(finder, tag);
    assert.deepEqual([open.partner?.name, open.partner?.code, open.address], ["Seller", `${tag}-Seller`, "Flat 12, Tower B"]);

    await prisma.agentListing.update({ where: { id }, data: { isBooked: true } });
    const [booked] = await find(poor, tag);
    assert.deepEqual([locked.booked, booked.booked, booked.partner, booked.address], [false, true, null, null], "a booked one is found and marked");
    await assert.rejects(openWithCredit(poor.id, id), /already booked/);

    // --- Buy requirement ---
    const need = await createBuyRequirement({ buyerId: buyer.id, name: "Amit", phone: "9000000001", city: tag, locality: "Sector 62", propertyType: "APARTMENT", bhk: 3, budgetLabel: "Up to ₹90 Lac", loan: "YES", contactTime: "EVENING" });
    for (let i = 0; i < 60 && told.length < 3; i++) await new Promise((r) => setTimeout(r, 250));
    assert.equal(told.filter((t) => t.title === "New client requirement").length, 3, "every active partner of the city is told");
    assert.ok(!told.some((t) => t.body.includes("9000000001")), "without the number");
    const [card] = await requirementBoardFor(finder.agentProfile!.id);
    assert.equal(card.title, "3 BHK Flat to buy");
    assert.deepEqual(card.rows, [["Budget", "Up to ₹90 Lac"], ["Home loan", "Yes"], ["Best time to call", "Evening"]]);
    assert.ok(!JSON.stringify(card).includes("9000000001"));
    await fulfilRequirement(need.id, finder.agentProfile!.id);
    await assert.rejects(fulfilRequirement(need.id, poor.agentProfile!.id), /alreadyTaken/);
    const [taken] = await takenRequirements(finder.agentProfile!.id);
    assert.deepEqual([taken.clientName, taken.clientPhone, taken.rows.length], ["Amit", "9000000001", 3]);
    const [mine] = await myRequirements(buyer.id);
    assert.deepEqual([mine.fulfilled, mine.partnerName, mine.title], [true, "Finder", "3 BHK Flat to buy"]);
    console.log("partner credit ok");
  } finally {
    await prisma.dispatchRequest.deleteMany({ where: { buyerId: buyer.id } });
    await prisma.userNotification.deleteMany({ where: { body: { contains: tag } } }); // the line in the admins' bell
    await prisma.masterProperty.delete({ where: { id: master.id } });
    await prisma.user.deleteMany({ where: { id: { in: [seller.id, finder.id, poor.id, buyer.id] } } });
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
