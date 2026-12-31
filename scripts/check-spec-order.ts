// Run: npx tsx scripts/check-spec-order.ts
// The listing page shows its details in the client's order, and no filled detail gets lost on the way.
import assert from "node:assert/strict";
import { SPEC_SECTIONS as S, TYPE_SPECS, buildSpecRows, sectionedSpecRows } from "../src/lib/propertyTypeSpec";

const std = {
  listingType: "RENT", societyName: "Green Park", bedrooms: 3, bathrooms: 2, areaSqft: 1450, carpetAreaSqft: 1200, floorNumber: 4, totalFloors: 12,
  furnishing: "SEMI_FURNISHED", facingDirection: "EAST", maintenanceCharges: 2000, securityDeposit: 50000, pgGender: "MALE", pgSharing: "DOUBLE", foodIncluded: true,
};
const ORDER: [string, string[]][] = [
  [S.basic, ["societyName", "bedrooms", "bathrooms", "carpetAreaSqft"]],
  [S.details, ["floorLevel", "furnishing", "facingDirection", "securityDeposit", "position", "pinCode", "balconies", "studyRoom", "topFloor", "gasPipeline"]],
  [S.amenities, ["bankLoan", "fireNoc", "openParking", "officeCabin", "pantry", "waterConnection", "commercialElectricity", "powerBackup", "security24x7", "cctv"]],
];
for (const [type, spec] of Object.entries(TYPE_SPECS)) {
  const typeDetails = Object.fromEntries(spec.extras.map((f) => [f.key, f.kind === "bool" ? true : f.kind === "select" ? f.options![0].value : f.kind === "number" ? 2 : f.key === "pinCode" ? "201301" : "text"]));
  const row = { ...std, typeDetails };
  const rows = sectionedSpecRows(type, row);
  assert.deepEqual(rows.map((r) => r.key).sort(), buildSpecRows(type, row).map((r) => r.key).sort(), type);
  let from = 0;
  for (const [section, keys] of ORDER) {
    const mine = rows.filter((r) => r.section === section).map((r) => r.key);
    assert.deepEqual(rows.slice(from, (from += mine.length)).map((r) => r.section), mine.map(() => section), type);
    const named = keys.filter((k) => rows.some((r) => r.key === k));
    assert.deepEqual(mine.filter((k) => keys.includes(k)), named, `${type} ${section}`);
  }
}
console.log("ok");
