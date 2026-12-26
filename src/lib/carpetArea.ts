/** Loading % is the common area as a share of the carpet area. Mirrored in the app's property_calculators_card.dart. */
export type CarpetInput = { mode: "exact" | "loading"; sba: number; carpet: number; loading: number; rate: number; extras: number; taxPct: number };

export function calculateCarpet(i: CarpetInput) {
  const sba = Math.max(0, i.sba);
  const carpet = i.mode === "exact" ? Math.min(sba, Math.max(0, i.carpet)) : sba / (1 + Math.max(0, i.loading) / 100);
  const common = sba - carpet;
  const loadingPct = carpet > 0 ? (common / carpet) * 100 : 0;
  const agreement = sba * Math.max(0, i.rate) + Math.max(0, i.extras);
  const taxes = (agreement * Math.max(0, i.taxPct)) / 100;
  const total = agreement + taxes;
  const verdict = loadingPct > 40 ? "Very High Loading (>40%)" : loadingPct > 30 ? "Moderate High-Rise" : loadingPct > 25 ? "Standard Market" : "Fair / Efficient";
  return {
    sba, carpet, common, loadingPct, agreement, taxes, total, verdict,
    efficiencyPct: sba > 0 ? (carpet / sba) * 100 : 0,
    commonCost: common * Math.max(0, i.rate),
    baseRate: carpet > 0 ? agreement / carpet : 0,
    trueRate: carpet > 0 ? total / carpet : 0,
  };
}

/** Building construction cost: built-up area per floor × floors × the typed cost per sq ft. */
export function calculateConstruction(areaPerFloor: number, floors: number, rate: number) {
  const area = Math.max(0, areaPerFloor) * Math.max(0, floors);
  const total = area * Math.max(0, rate);
  const pct = (p: number) => (total * p) / 100;
  return { area, total, civil: pct(65), finishing: pct(35), material: pct(62), labour: pct(33), design: pct(5) };
}
