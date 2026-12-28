// Run: npx tsx scripts/check-buzzer-rung.ts
import assert from "node:assert/strict";
import { areaKey, buzzerState, matchesPartner, rungPartners } from "../src/app/admin/buzzer-log/rung";

const partners = new Map([
  ["on", { status: "APPROVED", buzzerAlerts: true }],
  ["off", { status: "APPROVED", buzzerAlerts: false }],
  ["pending", { status: "PENDING", buzzerAlerts: true }],
]);
const ids = ["on", "off", "pending", "gone"];
assert.deepEqual(rungPartners("Rent Out / Sell", ids, partners), ["on"]);
assert.deepEqual(rungPartners("Property buzzer", ids, partners), ["on", "off"]);
assert.deepEqual(rungPartners("Find a partner", ids, partners), ids);
assert.equal(matchesPartner(" bea12 ", ["BEA123"]), true);
assert.equal(matchesPartner("BEA9", ["BEA123"]), false);
assert.equal(areaKey(" Sector 62, NOIDA "), areaKey("sector 62, noida"));
const rang = new Date(0);
assert.equal(buzzerState(false, false, rang, 100, 99), "RINGING");
assert.equal(buzzerState(false, false, rang, 100, 100), "MISSED");
assert.equal(buzzerState(false, false, null, 100, 0), "MISSED");
assert.equal(buzzerState(false, false, new Date(500), 100, 0), "HELD");
assert.equal(buzzerState(false, true, rang, 100, 0), "CLOSED");
assert.equal(buzzerState(true, true, rang, 100, 0), "PICKED");
console.log("ok");
