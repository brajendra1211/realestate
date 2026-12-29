// The icon panel of a brochure: npx tsx scripts/check-brochure.ts
import assert from "node:assert/strict";
import { tilesOf } from "../src/components/agent/BrochureView";
import type { BrochureData } from "../src/lib/brochure";

const flat: BrochureData = {
  title: "2 BHK", listingType: "RENT", propertyType: "APARTMENT", bedrooms: 2, bathrooms: 2, areaSqft: 1050, price: 22000, locality: "Sector 62", city: "Noida",
  society: null, furnishing: null, floor: "3 of 10", amenities: ["Lift", "Gym"], nearby: ["Mall: Omaxe Mall (4.2km)", "School (0.5km)"], images: [], propertyCode: "P-1",
  agent: { name: "A", code: "TST-01", phone: null, shop: null },
};
const names = (d: BrochureData, areaShown = false) => tilesOf(d, areaShown).map((x) => x.name);

// A brochure saved before the poster design has no specs and still fills its panel.
assert.deepEqual(names(flat), ["Area", "Bathrooms", "Floor", "Lift"].concat(["Gym", "Mall", "School"]).slice(0, 4));
// "No" is never printed, "Yes" becomes a facility, the same thing is not printed twice.
const specs = [{ label: "Lift available", value: "Yes" }, { label: "Swimming pool", value: "Yes" }, { label: "Bank loan available", value: "No" }, { label: "Pin code", value: "201301" }];
assert.deepEqual(names({ ...flat, specs }), ["Area", "Bathrooms", "Floor", "Lift", "Gym", "Swimming pool", "Mall", "School"]);
assert.ok(!names({ ...flat, specs }, true).includes("Area"));
// Hardly any details: still one full row.
assert.equal(names({ ...flat, bathrooms: null, areaSqft: null, floor: null, amenities: [], nearby: [] }).length, 4);
console.log("brochure ok");
