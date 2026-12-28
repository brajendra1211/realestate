// Money-math for Phase 3 ("Money Automation" — docs/platform-requirements.md §7).
// Kept as pure functions so the calculator's math is independently testable and
// every ledger-writing lib (deal.ts, investor.ts, payout.ts) rounds the same way.
//
// Rates are passed in (from SiteSettings, admin-editable at /admin/settings)
// rather than hardcoded, so the client can tune every commission % without a
// code change.

export function computeBrokerage(dealValue: number, brokeragePercent: number) {
  return Math.round(dealValue * (brokeragePercent / 100));
}

export type ProfitSplit = {
  agentShare: number;
  expenseShare: number;
  investorShare: number;
  companyShare: number;
};

export type ProfitSplitRates = {
  agentPercent: number;
  investorPercent: number;
  expensePercent?: number;
};

// Computes the 3-way profit split (35% Investor, 10% Agent, 55% Company)
// while keeping backward-compatibility for optional expenseShare.
export function computeProfitSplit(totalProfit: number, rates: ProfitSplitRates): ProfitSplit {
  const agentShare = Math.round(totalProfit * (rates.agentPercent / 100));
  const expenseShare = rates.expensePercent ? Math.round(totalProfit * (rates.expensePercent / 100)) : 0;
  const investorShare = Math.round(totalProfit * (rates.investorPercent / 100));
  const companyShare = totalProfit - agentShare - expenseShare - investorShare;
  return { agentShare, expenseShare, investorShare, companyShare };
}

export type TdsBreakdown = {
  grossAmount: number;
  tdsPercent: number;
  tdsAmount: number;
  netAmount: number;
};

export function computeTds(grossAmount: number, tdsPercent: number): TdsBreakdown {
  const tdsAmount = Math.round(grossAmount * (tdsPercent / 100));
  return { grossAmount, tdsPercent, tdsAmount, netAmount: grossAmount - tdsAmount };
}

// amount * percent/100, rounded — the shared shape behind every 50/50-style
// wallet split (unlock pass, Gold listing, dispatch fee).
export function computeSplit(amount: number, agentSplitPercent: number) {
  const agentSplit = Math.round(amount * (agentSplitPercent / 100));
  return { agentSplit, companySplit: amount - agentSplit };
}

/** How a listing fee is divided: a fixed share to the partner, the rest to the company. */
export function splitListingFee(fee: number, settings: { listingAgentShare: number }) {
  const agent = Math.min(settings.listingAgentShare, fee);
  return { fee, agent, company: fee - agent };
}

/** The one listing plan runs 30 days. GOLD is the 90-day plan sold before, for people who already paid for it. */
export const listingPlanDays = (plan: string) => (plan === "GOLD" ? 90 : 30);
