/**
 * Dummy partners, buyers, owners and properties for hand testing. Everything it makes is tagged so it can be removed
 * without touching real data, and real and dummy data work side by side.
 *
 *   npx tsx scripts/seed-test-data.ts            -> add (or refresh) the dummy data
 *   npx tsx scripts/seed-test-data.ts --remove   -> delete only the dummy data
 *
 * Tags: users have the email  <something>@test.pronesto.in  and a phone 90000 00xxx; listings have the slug prefix
 * "test-"; master properties have the masterId prefix "TEST-".
 *
 * Login without an SMS: set TEST_OTP_CODE=123456 (any code you like) in the server's .env and restart. Then these
 * phone numbers log in with that code. Real numbers still get a real OTP. Remove the variable to switch it off.
 *
 *   Partners (Prime, approved): 9000000001 .. 9000000020     Buyers: 9000000101 .. 9000000130
 *   Sellers: 9000000201 .. 9000000230                         Password for every dummy user: Test@12345
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

const REMOVE = process.argv.includes("--remove");
const DOMAIN = "test.pronesto.in";

// 20 spots spread over the NCR so every ring of the buzzer (5 / 10 / 15 km / everyone) has someone in it.
const SPOTS = [
  { key: "sec62", city: "Noida", area: "Sector 62", lat: 28.6271, lng: 77.3649 },
  { key: "sec50", city: "Noida", area: "Sector 50", lat: 28.5663, lng: 77.364 },
  { key: "sec18", city: "Noida", area: "Sector 18", lat: 28.57, lng: 77.3219 },
  { key: "sec137", city: "Noida", area: "Sector 137", lat: 28.5106, lng: 77.4066 },
  { key: "sec75", city: "Noida", area: "Sector 75", lat: 28.5872, lng: 77.3835 },
  { key: "gcw", city: "Greater Noida", area: "Gaur City", lat: 28.608, lng: 77.43 },
  { key: "pari", city: "Greater Noida", area: "Pari Chowk", lat: 28.4744, lng: 77.504 },
  { key: "alpha", city: "Greater Noida", area: "Alpha 1", lat: 28.4695, lng: 77.5165 },
  { key: "indira", city: "Ghaziabad", area: "Indirapuram", lat: 28.646, lng: 77.369 },
  { key: "vaishali", city: "Ghaziabad", area: "Vaishali", lat: 28.645, lng: 77.338 },
  { key: "rajnagar", city: "Ghaziabad", area: "Raj Nagar Extension", lat: 28.6995, lng: 77.4375 },
  { key: "dwarka", city: "Delhi", area: "Dwarka Sector 10", lat: 28.5921, lng: 77.046 },
  { key: "saket", city: "Delhi", area: "Saket", lat: 28.5245, lng: 77.2066 },
  { key: "rohini", city: "Delhi", area: "Rohini Sector 7", lat: 28.7041, lng: 77.1025 },
  { key: "laxmi", city: "Delhi", area: "Laxmi Nagar", lat: 28.6304, lng: 77.2773 },
  { key: "g56", city: "Gurugram", area: "Sector 56", lat: 28.422, lng: 77.1 },
  { key: "g82", city: "Gurugram", area: "Sector 82", lat: 28.3912, lng: 76.9926 },
  { key: "faridabad", city: "Faridabad", area: "Sector 15", lat: 28.4089, lng: 77.3178 },
  { key: "yeida", city: "Greater Noida", area: "Yamuna Expressway", lat: 28.3, lng: 77.55 },
  { key: "sonipat", city: "Sonipat", area: "Sector 27", lat: 28.9931, lng: 77.0151 },
];

// [propertyType, rent price, sale price, bedrooms, area sqft]. Plots, land and commercial have no bedrooms.
const KINDS: [string, number, number, number | null, number][] = [
  ["APARTMENT", 18000, 8500000, 2, 1100],
  ["INDEPENDENT_HOUSE", 40000, 18000000, 4, 2400],
  ["VILLA", 90000, 45000000, 5, 4200],
  ["BUILDER_FLOOR", 28000, 11000000, 3, 1500],
  ["PENTHOUSE", 120000, 52000000, 4, 3600],
  ["DUPLEX", 55000, 22000000, 4, 2600],
  ["PLOT", 0, 7500000, null, 1800],
  ["LAND", 0, 15000000, null, 9000],
  ["COMMERCIAL", 85000, 30000000, null, 2200],
  ["OFFICE", 60000, 18000000, null, 1400],
  ["SHOP", 45000, 14000000, null, 600],
  ["WAREHOUSE", 120000, 38000000, null, 8000],
  ["PG", 9000, 0, 1, 250],
  ["FARM_HOUSE", 150000, 60000000, 5, 9000],
  ["COMMERCIAL_PLOT", 0, 25000000, null, 3000],
  ["CAFE_RESTAURANT", 70000, 20000000, null, 900],
];

async function remove() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const listings = await prisma.agentListing.findMany({ where: { slug: { startsWith: "test-" } }, select: { id: true } });
  const listingIds = listings.map((l) => l.id);
  await prisma.buzzLog.deleteMany({ where: { agentListingId: { in: listingIds } } });
  await prisma.buyerInterest.deleteMany({ where: { OR: [{ agentListingId: { in: listingIds } }, { buyerId: { in: userIds } }] } });
  await prisma.listingRequest.deleteMany({ where: { OR: [{ agentListingId: { in: listingIds } }, { userId: { in: userIds } }] } });
  await prisma.agentListing.deleteMany({ where: { id: { in: listingIds } } });
  await prisma.masterProperty.deleteMany({ where: { masterId: { startsWith: "TEST-" } } });
  await prisma.agentProfile.updateMany({ where: { userId: { in: userIds }, referringAgentId: { not: null } }, data: { referringAgentId: null } });
  const del = await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  console.log(`Removed ${del.count} dummy users and ${listingIds.length} dummy listings.`);
}

async function user(email: string, name: string, phone: string, role: "AGENT" | "BUYER" | "OWNER", passwordHash: string, extra: object = {}) {
  return prisma.user.upsert({
    where: { email },
    update: { name, phone, role, verified: true, ...extra },
    create: { email, name, phone, role, verified: true, passwordHash, ...extra },
  });
}

async function add() {
  const passwordHash = await bcrypt.hash("Test@12345", 10);
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  // 20 partners, one at each spot.
  const agents: { id: string; code: string; spot: (typeof SPOTS)[number] }[] = [];
  for (let i = 0; i < SPOTS.length; i++) {
    const s = SPOTS[i];
    const n = String(i + 1).padStart(2, "0");
    const code = `TST-${n}`;
    const u = await user(`partner${n}@${DOMAIN}`, `Test Partner ${n} (${s.area})`, `+91900000${String(i + 1).padStart(4, "0")}`, "AGENT", passwordHash);
    const data = {
      agentCode: code, city: s.city, shopName: `Test Realty ${s.area}`, shopAddress: `Shop 1, ${s.area}, ${s.city}`,
      shopLatitude: s.lat, shopLongitude: s.lng, yearsExperience: 5, status: "APPROVED" as const, planTier: "PRIME" as const,
      primeStatus: true, buzzerAlerts: true, listingAlerts: true, verifiedAt: new Date(),
    };
    const a = await prisma.agentProfile.upsert({ where: { userId: u.id }, update: data, create: { userId: u.id, ...data } });
    agents.push({ id: a.id, code, spot: s });
  }

  // 30 buyers and 30 sellers (owners).
  for (let i = 1; i <= 30; i++) await user(`buyer${String(i).padStart(2, "0")}@${DOMAIN}`, `Test Buyer ${i}`, `+919000000${100 + i}`, "BUYER", passwordHash);
  const sellers = [];
  for (let i = 1; i <= 30; i++) sellers.push(await user(`seller${String(i).padStart(2, "0")}@${DOMAIN}`, `Test Seller ${i}`, `+919000000${200 + i}`, "OWNER", passwordHash));

  // 100 properties: 15 put up by the admin (company listings, no partner), 15 by partners on their own,
  // 70 by sellers (each seller's own listing; the buzzer goes to partners around it). Rent and sale alternate and
  // every property type is used.
  let rentN = 0, saleN = 0;
  for (let n = 0; n < 100; n++) {
    const spot = SPOTS[(n * 7) % SPOTS.length];
    const k = KINDS[n % KINDS.length];
    const [ptype, rentPrice, salePrice, beds, area] = k;
    // PG is rent only; plots / land / commercial plots are sale only; the rest alternate.
    let kind: "RENT" | "SALE" = n % 2 === 0 ? "RENT" : "SALE";
    if (rentPrice === 0) kind = "SALE";
    if (salePrice === 0) kind = "RENT";
    kind === "RENT" ? rentN++ : saleN++;
    const by = n < 15 ? "admin" : n < 30 ? "partner" : "seller";
    const owner = by === "seller" ? sellers[(n - 30) % sellers.length] : null;
    const partner = by === "partner" ? (agents.find((a) => a.spot.key === spot.key) ?? agents[n % agents.length]) : null;
    const jitter = ((n % 9) - 4) * 0.004; // spreads the properties a few km around the spot
    const slug = `test-${String(n + 1).padStart(3, "0")}-${by}-${ptype.toLowerCase().replace(/_/g, "-")}-${kind.toLowerCase()}`;
    const master = await prisma.masterProperty.upsert({
      where: { masterId: `TEST-${String(n + 1).padStart(3, "0")}` }, update: {},
      create: { masterId: `TEST-${String(n + 1).padStart(3, "0")}`, city: spot.city, locality: spot.area, latitude: spot.lat + jitter, longitude: spot.lng - jitter },
    });
    const label = ptype.replace(/_/g, " ").toLowerCase();
    const data = {
      masterPropertyId: master.id, agentId: partner?.id ?? null, source: (by === "seller" ? "CUSTOMER_GOLD" : "AGENT") as "AGENT" | "CUSTOMER_GOLD",
      approvalStatus: "APPROVED" as const,
      title: `${beds ? `${beds} BHK ` : ""}${label} for ${kind === "RENT" ? "rent" : "sale"} in ${spot.area}`,
      description: `Dummy ${label} for ${kind === "RENT" ? "rent" : "sale"} in ${spot.area}, ${spot.city}. Put up by ${by === "admin" ? "the company" : by === "partner" ? "a partner" : "the owner"}. Made for testing.`,
      listingType: kind, propertyType: ptype as never, bedrooms: beds, bathrooms: beds ? Math.max(1, beds - 1) : null, areaSqft: area,
      price: kind === "RENT" ? rentPrice : salePrice, exactAddress: `Unit ${100 + n}, Test Complex, ${spot.area}, ${spot.city}`,
      listingExpiresAt: expires, isDelisted: false,
    };
    const listing = await prisma.agentListing.upsert({ where: { slug }, update: data, create: { slug, ...data } });
    if (owner) {
      const token = `test-${listing.id}`;
      await prisma.listingRequest.upsert({
        where: { statusToken: `${token}-s` }, update: {},
        create: {
          userId: owner.id, ownerName: owner.name, ownerPhone: owner.phone ?? "", city: spot.city, locality: spot.area, propertyType: ptype,
          expectedPrice: data.price, purpose: kind === "RENT" ? "RENT" : "SELL", amount: 0, agentSplit: 0, companySplit: 0,
          status: "SUBMITTED", statusToken: `${token}-s`, formToken: `${token}-f`, agentListingId: listing.id, paidAt: new Date(),
        },
      });
    }
  }

  // A few partners attached to other people's properties (the "same property, several partners" case).
  const attachTo = await prisma.agentListing.findMany({ where: { slug: { startsWith: "test-" } }, orderBy: { slug: "asc" }, take: 40, select: { id: true, agentId: true } });
  let attached = 0;
  for (let i = 0; i < attachTo.length && attached < 10; i += 4) {
    const other = agents[(i * 3 + 5) % agents.length];
    if (attachTo[i].agentId === other.id) continue;
    await prisma.agentListingAttachedAgent.upsert({
      where: { agentListingId_agentId: { agentListingId: attachTo[i].id, agentId: other.id } }, update: {},
      create: { agentListingId: attachTo[i].id, agentId: other.id, source: "ADMIN" },
    });
    attached++;
  }

  console.log(`Done: ${agents.length} partners (TST-01..TST-20), 30 buyers, 30 sellers, 100 properties (${rentN} rent, ${saleN} sale: 15 admin, 15 partner, 70 seller), ${attached} extra attached partners.`);
  console.log("Phones: partners 9000000001-20, buyers 9000000101-130, sellers 9000000201-230. Password Test@12345.");
  console.log(process.env.TEST_OTP_CODE ? "TEST_OTP_CODE is set: those numbers log in with it." : "TEST_OTP_CODE is NOT set here: add it to the server .env to log in without an SMS.");
}

(REMOVE ? remove() : add())
  .catch((e) => {
    console.error("FAILED:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect().then(() => process.exit()));
