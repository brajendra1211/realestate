// Run: npx tsx scripts/check-requirement-rows.ts
// A buyer's own requirement as the partner reads it: every answer once, empty answers left out, name not repeated.
import assert from "node:assert/strict";
import { buyRequirementRows, requirementRows } from "../src/lib/requirementRows";

const details = { name: "Amit", city: "Noida", locality: "Sector 62", society: "", timeline: "3_MONTHS", loan: "YES", parking: "", notes: "East facing" };
assert.deepEqual(requirementRows({ purpose: "BUY", propertyType: "APARTMENT", bhk: 3, budgetLabel: "₹80 Lac to ₹1 Cr", requirementDetails: details }), [
  ["Looking for", "3 BHK Flat to buy"],
  ["Where", "Sector 62, Noida"],
  ["Budget", "₹80 Lac to ₹1 Cr"],
  ["Wants to buy", "1 to 3 months"],
  ["Home loan", "Yes"],
  ["Other needs", "East facing"],
]);
assert.deepEqual(
  requirementRows({ purpose: "RENT", propertyType: null, bhk: 2, budgetLabel: "₹20,000", requirementDetails: { city: "Noida", rows: [["Rent budget", "₹20,000"], ["BHK", "2"]], notes: "" } }),
  [["Looking for", "Any property on rent"], ["Where", "Noida"], ["Rent budget", "₹20,000"], ["BHK", "2"]],
);
assert.deepEqual(buyRequirementRows(details).slice(0, 3), [["Name", "Amit"], ["City", "Noida"], ["Area / sector", "Sector 62"]]);
assert.deepEqual(buyRequirementRows(null), []);
console.log("requirement rows ok");
