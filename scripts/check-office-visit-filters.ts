// Run: npx tsx scripts/check-office-visit-filters.ts
import assert from "node:assert/strict";
import { guestWhere, phoneSearch, readVisitFilters, visitDateRanges, visitWhere } from "../src/lib/officeVisitFilter";

const where = (sp: Record<string, string>) => visitWhere(readVisitFilters(sp), ["A"], ["C"]).AND as object[];

assert.deepEqual(where({}), [], "no filter: everything");
assert.deepEqual(where({ from: "31-12-2026", purpose: "x", visited: "maybe", sort: "x" }), [], "wrong values are ignored");
assert.deepEqual(
  where({ from: "2026-12-30", to: "2026-12-30" }),
  [{ visitedAt: { gte: new Date("2026-12-29T18:30:00Z") } }, { visitedAt: { lt: new Date("2026-12-30T18:30:00Z") } }],
  "one whole day in India",
);
assert.deepEqual(where({ purpose: "NONE" }), [{ purpose: null }]);
assert.deepEqual(where({ city: "Noida" }), [{ agentId: { in: ["C"] } }]);
assert.deepEqual(where({ relation: "INVESTOR", interest: "BUY" }), [{ visitors: { some: { relation: "INVESTOR", interest: "BUY" } } }], "the same person");
assert.equal(guestWhere(readVisitFilters({})), null);
assert.equal(phoneSearch("+91 98765 43210"), "9876543210");
assert.equal(phoneSearch("Sector 62"), "Sector 62");
assert.equal(phoneSearch("100%"), "100%");

// 1 Jan 2027, 1:00 am in India is still 31 Dec in UTC.
const ranges = Object.fromEntries(visitDateRanges(Date.parse("2027-01-01T01:00:00+05:30")).map((r) => [r.label, [r.from, r.to]]));
assert.deepEqual(ranges["Today"], ["2027-01-01", "2027-01-01"]);
assert.deepEqual(ranges["Yesterday"], ["2026-12-31", "2026-12-31"]);
assert.deepEqual(ranges["Last 7 days"], ["2026-12-26", "2027-01-01"]);
assert.deepEqual(ranges["This month"], ["2027-01-01", "2027-01-01"]);
assert.deepEqual(ranges["Last month"], ["2026-12-01", "2026-12-31"]);
console.log("ok");
process.exit(0);
