// Run: npx tsx scripts/check-b2b.ts
// Radius choices, and who may move a deal where: a partner can never reach the stage that pays the wallets.
import assert from "node:assert/strict";
import { BROADCAST_RADII, UNLIMITED_KM, broadcastRadius, canMoveDeal, radiusLabel } from "../src/lib/b2b";

assert.deepEqual(BROADCAST_RADII.map(radiusLabel), ["5 km", "10 km", "15 km", "Unlimited"]);
for (const km of BROADCAST_RADII) assert.equal(broadcastRadius(km), km);
assert.equal(broadcastRadius(1), 5); // app versions from before
assert.equal(broadcastRadius(3), 5);
for (const bad of [0, -5, 7, 500, UNLIMITED_KM + 1, NaN, Infinity]) assert.equal(broadcastRadius(bad), null);

const all = ["ACTIVE", "TOKEN_RECEIVED", "AGREEMENT_DONE", "REGISTRY_COMPLETED", "CLOSED", "CANCELLED"] as const;
const moves = (by: "PARTNER" | "ADMIN") => all.flatMap((from) => all.filter((to) => canMoveDeal(by, from, to)).map((to) => `${from}>${to}`));
assert.deepEqual(moves("PARTNER"), ["ACTIVE>TOKEN_RECEIVED", "ACTIVE>CANCELLED", "TOKEN_RECEIVED>AGREEMENT_DONE", "TOKEN_RECEIVED>CANCELLED"]);
// Paid once and never taken back: nothing leads into the registry stage twice, or out of it except to CLOSED.
assert.deepEqual(moves("ADMIN").filter((m) => /REGISTRY|CLOSED/.test(m)), [
  "ACTIVE>REGISTRY_COMPLETED", "TOKEN_RECEIVED>REGISTRY_COMPLETED", "AGREEMENT_DONE>REGISTRY_COMPLETED", "REGISTRY_COMPLETED>CLOSED",
]);
console.log("ok");
