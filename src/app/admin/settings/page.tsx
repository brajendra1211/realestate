import MoneyInput from "@/components/MoneyInput";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SingleImageField } from "@/components/SingleImageField";
import Link from "next/link";
import { updateSiteSettings, updateChatbotSettings } from "../actions";

type SearchParams = Promise<{ saved?: string; tab?: string }>;

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  placeholder,
  type = "text",
  span = false,
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  type?: string;
  span?: boolean;
}) {
  // A rupee setting also shows its amount in words.
  const Input = type === "number" && label.includes("(₹)") ? MoneyInput : "input";
  return (
    <div className={span ? "sm:col-span-2" : undefined}>
      <label className="text-sm font-medium text-slate-700">{label}</label>
      <Input
        type={type}
        name={name}
        defaultValue={defaultValue ?? undefined}
        placeholder={placeholder}
        suppressHydrationWarning={type === "email"}
        className={inputClass}
      />
    </div>
  );
}

function TextAreaField({
  label,
  name,
  defaultValue,
  placeholder,
  rows = 3,
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <div className="sm:col-span-2">
      <label className="text-sm font-medium text-slate-700">{label}</label>
      <textarea
        name={name}
        rows={rows}
        defaultValue={defaultValue ?? undefined}
        placeholder={placeholder}
        className={inputClass}
      />
    </div>
  );
}

export default async function AdminSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");

  const { saved, tab: rawTab } = await searchParams;
  const tab = rawTab === "chatbot" ? "chatbot" : "general";
  const settings = await prisma.siteSettings.findUnique({ where: { id: "singleton" } });

  return (
    <div className="px-4 py-8 sm:px-8 lg:px-10">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Website settings</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Branding, homepage lead-gen CTAs, and SEO metadata for the whole site.
        </p>
      </div>

      <div className="mt-6 flex max-w-3xl gap-1 rounded-xl border border-slate-200 bg-white p-1">
        <Link
          href="/admin/settings?tab=general"
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === "general" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          General
        </Link>
        <Link
          href="/admin/settings?tab=chatbot"
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            tab === "chatbot" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          Guddy AI Chatbot
        </Link>
      </div>

      {saved === "1" && (
        <div className="mt-4 max-w-3xl rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-xs flex items-center gap-2">
          <span className="text-base">✓</span>
          <span>
            {tab === "chatbot"
              ? "Guddy AI quick-start chips updated successfully!"
              : "Settings & pricing updated successfully! All platform fees, partner splits, plan rates, and target defaults are now active."}
          </span>
        </div>
      )}

      {tab === "chatbot" ? (
        <form action={updateChatbotSettings} className="mt-6 max-w-3xl space-y-6">
          <Section
            title="Guddy AI Chatbot"
            description="Tappable quick-start chips shown as soon as the chat opens, before the visitor types anything — e.g. Sale, Purchase, Rent Out, I want a 3BHK property. One per line, in the order they should appear."
          >
            <TextAreaField
              label="Quick-start chips"
              name="chatbotQuickReplies"
              defaultValue={settings?.chatbotQuickReplies}
              placeholder={"Sale\nPurchase\nRent Out\nI want a 3BHK property"}
              rows={5}
            />
          </Section>

          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Save chatbot settings
          </button>
        </form>
      ) : (
      <form action={updateSiteSettings} className="mt-6 max-w-3xl space-y-6">
        <Section title="Branding" description="Your site name and logo, shown across the whole site.">
          <Field label="Site name" name="siteName" defaultValue={settings?.siteName ?? "Pronesto"} />
          <Field label="Tagline" name="tagline" defaultValue={settings?.tagline} />
          <SingleImageField name="logoUrl" label="Logo (navbar)" defaultValue={settings?.logoUrl} />
          <SingleImageField name="favicon" label="Favicon" defaultValue={settings?.favicon} />
        </Section>

        <Section
          title="Homepage & lead generation"
          description="The hero section and primary call-to-action buyers/sellers see first."
        >
          <Field label="Hero title" name="heroTitle" defaultValue={settings?.heroTitle} span />
          <TextAreaField label="Hero subtitle" name="heroSubtitle" defaultValue={settings?.heroSubtitle} />
          <SingleImageField name="heroImage" label="Hero background image" defaultValue={settings?.heroImage} />
          <Field label="CTA button text" name="ctaText" defaultValue={settings?.ctaText} placeholder="List a property" />
          <Field label="CTA button link" name="ctaLink" defaultValue={settings?.ctaLink} placeholder="/register" />
          <Field
            label="WhatsApp number (for chat button)"
            name="whatsappNumber"
            defaultValue={settings?.whatsappNumber}
            placeholder="+91 90000 00000"
          />
        </Section>

        <Section title="Contact details" description="Shown in the footer and used for structured data.">
          <Field label="Contact email" name="contactEmail" type="email" defaultValue={settings?.contactEmail} />
          <Field label="Contact phone" name="contactPhone" defaultValue={settings?.contactPhone} />
          <TextAreaField label="Contact address" name="contactAddress" defaultValue={settings?.contactAddress} />
        </Section>

        <Section
          title="SEO"
          description="Default meta title/description used site-wide when a page doesn't set its own. This drives how the site appears in Google search results and social shares — the most important part for organic traffic."
        >
          <Field
            label="Default meta title"
            name="metaTitle"
            defaultValue={settings?.metaTitle}
            placeholder={settings?.siteName ?? "Pronesto"}
            span
          />
          <TextAreaField
            label="Default meta description"
            name="metaDescription"
            defaultValue={settings?.metaDescription}
            placeholder="Buy, sell, and rent homes with verified channel partners across the city."
          />
          <SingleImageField
            name="ogImage"
            label="Social share image (OG image)"
            defaultValue={settings?.ogImage}
          />
          <Field
            label="Google Analytics measurement ID"
            name="googleAnalyticsId"
            defaultValue={settings?.googleAnalyticsId}
            placeholder="G-XXXXXXXXXX"
          />
          <Field
            label="Google Search Console verification code"
            name="googleSiteVerification"
            defaultValue={settings?.googleSiteVerification}
            placeholder="content value from the meta tag"
          />
        </Section>

        <Section title="Social links">
          <Field label="Instagram" name="instagramUrl" type="url" defaultValue={settings?.instagramUrl} placeholder="https://instagram.com/…" />
          <Field label="Facebook" name="facebookUrl" type="url" defaultValue={settings?.facebookUrl} placeholder="https://facebook.com/…" />
          <Field label="YouTube" name="youtubeUrl" type="url" defaultValue={settings?.youtubeUrl} placeholder="https://youtube.com/…" />
          <Field label="LinkedIn" name="linkedinUrl" type="url" defaultValue={settings?.linkedinUrl} placeholder="https://linkedin.com/…" />
        </Section>

        <Section
          title="Payments"
          description="TDS deducted automatically from a channel partner's wallet balance when a payout is processed."
        >
          <Field
            label="TDS percentage"
            name="tdsPercent"
            type="number"
            defaultValue={String(settings?.tdsPercent ?? 5)}
          />
        </Section>

        <Section
          title="Channel Partner plan"
          description="One plan for every partner, paid at registration and then every month. It gives the partner code, unlimited listings and buyer leads."
        >
          <Field
            label="Partner plan price (₹ per month)"
            name="agentPrimePlanPrice"
            type="number"
            defaultValue={String(settings?.agentPrimePlanPrice ?? 9)}
          />
          <Field
            label="Partner referral split (%)"
            name="agentPlanSplitPercent"
            type="number"
            defaultValue={String(settings?.agentPlanSplitPercent ?? 50)}
            placeholder="Share of a new partner's first payment that goes to the partner who referred them"
          />
        </Section>

        <Section
          title="Property listing plan"
          description="One fee for one property for 30 days, new or renewed. The partner's share goes to the wallet when the property is an owner's; a partner listing their own property pays the full fee to the company."
        >
          <Field
            label="Listing fee (₹ per property, 30 days)"
            name="basicListingFee"
            type="number"
            defaultValue={String(settings?.basicListingFee ?? 249)}
          />
          <Field
            label="Partner's share of the listing fee (₹)"
            name="listingAgentShare"
            type="number"
            defaultValue={String(settings?.listingAgentShare ?? 240)}
            placeholder="The rest of the fee is the company's"
          />
        </Section>

        <Section
          title="Buyer plan"
          description="Paid once: opens every property and every partner shop for that buyer. The same amount is charged for each buzzer search and each Buy or Rent requirement."
        >
          <Field
            label="Buyer fee (₹)"
            name="unlockPassAmount"
            type="number"
            defaultValue={String(settings?.unlockPassAmount ?? 9)}
          />
          <Field
            label="Partner's share of the buyer fee (%)"
            name="unlockAgentSplitPercent"
            type="number"
            defaultValue={String(settings?.unlockAgentSplitPercent ?? 50)}
          />
        </Section>

        <Section
          title="Deals, Brokerage & Referral Partner Sharing"
          description="Every payout % and fee for B2B deals, registration fees, and profit sharing across closed transactions."
        >
          <Field
            label="Brokerage per side (%)"
            name="brokeragePercent"
            type="number"
            defaultValue={String(settings?.brokeragePercent ?? 1)}
            placeholder="1% of deal value, to each of buyer's/seller's channel partner"
            span
          />
          <Field
            label="Referral Partner registration fee (₹)"
            name="investorRegistrationFee"
            type="number"
            defaultValue={String(settings?.investorRegistrationFee ?? 20000)}
            placeholder="Registration fee for new Referral Partners"
          />
          <Field
            label="Referral Partner registration referral (%)"
            name="investorReferralPercent"
            type="number"
            defaultValue={String(settings?.investorReferralPercent ?? 10)}
            placeholder="% credited to referring partner wallet"
          />
          <Field
            label="Deal profit — Referral Partner share (%)"
            name="profitInvestorSharePercent"
            type="number"
            defaultValue={String(settings?.profitInvestorSharePercent ?? 35)}
          />
          <Field
            label="Deal profit — Channel Partner share (%)"
            name="profitAgentSharePercent"
            type="number"
            defaultValue={String(settings?.profitAgentSharePercent ?? 10)}
          />
          <Field
            label="Deal profit — Company Expense / Reserve share (%, default 0)"
            name="profitExpenseSharePercent"
            type="number"
            defaultValue={String(settings?.profitExpenseSharePercent ?? 0)}
          />
          <div>
            <label className="text-sm font-medium text-slate-700">Deal profit — Company unified share</label>
            <p className={inputClass + " bg-slate-50 text-slate-700 font-bold"}>
              Remainder — 100% minus Referral Partner &amp; Agent shares ({100 - (settings?.profitInvestorSharePercent ?? 35) - (settings?.profitAgentSharePercent ?? 10) - (settings?.profitExpenseSharePercent ?? 0)}%)
            </p>
          </div>
        </Section>

        <Section
          title="Channel Partner Review Targets (Global Defaults)"
          description="Default cycle goals assigned to all channel partners. Can also be overridden individually per partner from the Targets admin page."
        >
          <Field
            label="Target Review Cycle (Days)"
            name="partnerTargetDays"
            type="number"
            defaultValue={String(settings?.partnerTargetDays ?? 30)}
            placeholder="Default 30 days"
          />
          <Field
            label="Target: Properties Listed"
            name="partnerTargetProperties"
            type="number"
            defaultValue={String(settings?.partnerTargetProperties ?? 20)}
            placeholder="Default 20 properties"
          />
          <Field
            label="Target: Downline Channel Partners"
            name="partnerTargetSubPartners"
            type="number"
            defaultValue={String(settings?.partnerTargetSubPartners ?? 10)}
            placeholder="Default 10 sub-partners"
          />
          <Field
            label="Target: Referral Partners Added"
            name="partnerTargetInvestors"
            type="number"
            defaultValue={String(settings?.partnerTargetInvestors ?? 3)}
            placeholder="Default 3 referral partners"
          />
        </Section>

        <Section title="Footer">
          <TextAreaField label="Footer text" name="footerText" defaultValue={settings?.footerText} />
        </Section>

        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Save settings
        </button>
      </form>
      )}
    </div>
  );
}