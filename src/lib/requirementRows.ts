import { PROPERTY_TYPE_LABELS } from "@/lib/format";

/** One line of a customer's details: what it is, and the answer. */
export type DetailRow = [label: string, value: string];

const LABELS: Record<string, Record<string, string>> = {
  buyingFor: { SELF_USE: "Self use", INVESTMENT: "Investment" },
  timeline: { IMMEDIATE: "Immediately", "1_MONTH": "Within 1 month", "3_MONTHS": "1 to 3 months", "6_MONTHS": "3 to 6 months", EXPLORING: "Just exploring" },
  loan: { YES: "Yes", NO: "No" },
  furnishing: { ANY: "Any", FURNISHED: "Furnished", SEMI_FURNISHED: "Semi-furnished", UNFURNISHED: "Unfurnished" },
  parking: { YES: "Needed", NO: "Not needed" },
  contactTime: { MORNING: "Morning", AFTERNOON: "Afternoon", EVENING: "Evening", ANYTIME: "Anytime" },
};
const WHO_AND_WHERE: [string, string][] = [["name", "Name"], ["city", "City"], ["locality", "Area / sector"], ["society", "Society / project"]];
const ANSWERS: [string, string][] = [
  ["size", "Size wanted"], ["buyingFor", "Buying for"], ["timeline", "Wants to buy"], ["loan", "Home loan"], ["furnishing", "Furnishing"],
  ["parking", "Parking"], ["contactTime", "Best time to call"], ["notes", "Other needs"],
];

const rowsOf = (d: Record<string, string>, fields: [string, string][]) =>
  fields.map(([k, label]) => [label, LABELS[k]?.[d[k]] ?? d[k]] as DetailRow).filter(([, v]) => v);

/** The customer's Buy requirement as label / value pairs (empty answers left out). */
export function buyRequirementRows(json: unknown): DetailRow[] {
  if (!json || typeof json !== "object") return [];
  return rowsOf(json as Record<string, string>, [...WHO_AND_WHERE, ...ANSWERS]);
}

type Requirement = { purpose: string; propertyType: string | null; bhk: number | null; budgetLabel: string | null; requirementDetails: unknown };

/** What a buyer asked for in their own Buy or Rent requirement, for the partner who already has their number. */
export function requirementRows(r: Requirement): DetailRow[] {
  const d = (r.requirementDetails ?? {}) as Record<string, string> & { rows?: DetailRow[] };
  const rent = r.purpose === "RENT";
  const type = r.propertyType ? (PROPERTY_TYPE_LABELS[r.propertyType] ?? r.propertyType) : "Any property";
  const rows: DetailRow[] = [
    ["Looking for", `${!rent && r.bhk ? `${r.bhk} BHK ` : ""}${type} ${rent ? "on rent" : "to buy"}`],
    ["Where", [d.society, d.locality, d.city].filter(Boolean).join(", ")],
    // The Rent form already saved its budget and every answer as rows.
    ...(rent ? [...(d.rows ?? []), ["Other needs", d.notes] as DetailRow] : [["Budget", r.budgetLabel ?? ""] as DetailRow, ...rowsOf(d, ANSWERS)]),
  ];
  return rows.filter(([, v]) => v);
}
