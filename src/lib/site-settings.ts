import { prisma } from "@/lib/prisma";

const DEFAULT_SETTINGS = {
  siteName: "Pronesto",
  tagline: "India's Verified PropTech Platform",
  logoUrl: null as string | null,
  favicon: null as string | null,
  heroImage: null as string | null,
  heroTitle: "Find Your Dream Home with Pronesto",
  heroSubtitle:
    "Buy, sell, and rent homes with verified channel partners across India.",
  ctaText: "List a property",
  ctaLink: "/register",
  whatsappNumber: null as string | null,
  contactEmail: null as string | null,
  contactPhone: null as string | null,
  contactAddress: null as string | null,
  instagramUrl: null as string | null,
  facebookUrl: null as string | null,
  youtubeUrl: null as string | null,
  linkedinUrl: null as string | null,
  footerText: null as string | null,
  metaTitle: null as string | null,
  metaDescription: null as string | null,
  ogImage: null as string | null,
  googleAnalyticsId: null as string | null,
  googleSiteVerification: null as string | null,
  tdsPercent: 5,
  brokeragePercent: 1,
  profitAgentSharePercent: 10,
  profitExpenseSharePercent: 0,
  profitInvestorSharePercent: 35,
  investorRegistrationFee: 20000,
  investorReferralPercent: 10,
  agentReferralPercent: 10,
  unlockPassAmount: 9,
  unlockAgentSplitPercent: 50,
  goldListingAmount: 500,
  goldAgentSplitPercent: 50,
  agentBasicPlanPrice: 999,
  agentPrimePlanPrice: 1999,
  agentPlanSplitPercent: 50,
  basicListingFee: 299,
  goldListingFee: 499,
  listingSplitPercent: 50,
  manualCommissionTypes: "",
  partnerTargetDays: 30,
  partnerTargetProperties: 20,
  partnerTargetSubPartners: 10,
  partnerTargetInvestors: 3,
  chatbotQuickReplies: "Sale\nPurchase\nRent Out\nI want a 3BHK property" as string | null,
};

// One label per line, as edited in the admin textarea.
export function parseChatbotQuickReplies(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export async function getSiteSettings() {
  const settings = await prisma.siteSettings.findUnique({
    where: { id: "singleton" },
  });
  return settings ?? DEFAULT_SETTINGS;
}
