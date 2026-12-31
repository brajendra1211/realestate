// Run: npx tsx scripts/check-join-address.ts
// The typed address and the chosen location become one line, and saving a form again does not add the location twice.
import assert from "node:assert/strict";
import { joinAddress } from "../src/lib/joinAddress";

const once = joinAddress("Flat 302, Tower B, ", "Sector 74, Noida");
assert.equal(once, "Flat 302, Tower B, Sector 74, Noida");
assert.equal(joinAddress(once, "sector 74, noida"), once);
assert.equal(joinAddress("", " Sector 74 "), "Sector 74");
assert.equal(joinAddress("Flat 302", null), "Flat 302");
console.log("ok");
