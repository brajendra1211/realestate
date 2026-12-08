// Budgets go up to ₹1000 Cr, but the budget columns are 32-bit integers (about ₹214 Cr at most). A bigger budget is
// stored as that maximum; the label saved with the request still says what the customer chose.
const MAX_INT = 2_147_483_647;

export function dbBudget(value: number | null | undefined): number | null {
  return value == null || !Number.isFinite(value) ? null : Math.min(Math.max(Math.round(value), 0), MAX_INT);
}
