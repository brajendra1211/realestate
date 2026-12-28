// Run: npx tsx scripts/check-quiet-hours.ts
import assert from "node:assert/strict";
import { isQuietHours, ringAt } from "../src/lib/quietHours";

const ist = (s: string) => Date.parse(`${s}+05:30`);
const rings = (s: string) => ringAt(ist(s)).getTime();

assert.equal(rings("2026-12-27T22:59:59"), ist("2026-12-27T22:59:59"));
assert.equal(rings("2026-12-27T23:00:00"), ist("2026-12-28T07:00:00"));
assert.equal(rings("2026-12-31T23:30:00"), ist("2027-01-01T07:00:00"));
assert.equal(rings("2026-12-28T00:00:00"), ist("2026-12-28T07:00:00"));
assert.equal(rings("2026-12-28T03:00:00"), ist("2026-12-28T07:00:00"));
// 5:30 am in India is midnight UTC: the day must not slip.
assert.equal(rings("2026-12-28T05:30:00"), ist("2026-12-28T07:00:00"));
assert.equal(rings("2026-12-28T07:00:00"), ist("2026-12-28T07:00:00"));
assert.equal(isQuietHours(ist("2026-12-28T06:59:59")), true);
assert.equal(isQuietHours(ist("2026-12-28T07:00:00")), false);
assert.equal(isQuietHours(ist("2026-12-28T14:00:00")), false);
console.log("ok");
