import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { PageBanner } from "@/components/ui/PageBanner";
import { DocBlocks, type Block } from "@/components/content/DocBlocks";
import terms from "@/content/docs/terms.json";
import consent from "@/content/docs/consent.json";

export const metadata = { title: "Terms & Conditions" };

const H = "font-display mt-8 text-xl font-semibold text-ink";

export default async function TermsPage() {
  const { siteName, contactEmail, unlockPassAmount, basicListingFee, agentPrimePlanPrice } = await getSiteSettings();
  const email = contactEmail ?? "support@pronesto.in";

  return (
    <div className="bg-slate-50">
      <PageBanner className="rounded-t-none" art="home" eyebrow="Legal" title="Terms & Conditions" subtitle="Last updated: November 2026" />
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link href="/" className="text-sm font-semibold text-brand-700 hover:underline">
          ← Back to {siteName}
        </Link>
        <div className="mt-6 space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 text-sm leading-relaxed text-slate-700 shadow-soft sm:p-10">
          <div className="rounded-2xl border border-neon-300/60 bg-neon-50/50 p-5">
            <DocBlocks blocks={consent as Block[]} />
          </div>

          <DocBlocks blocks={terms as Block[]} />

          <h2 className="font-display mt-12 border-t border-slate-100 pt-8 text-2xl font-semibold text-ink">Platform usage rules</h2>
          <p>
            These terms apply to everyone who uses {siteName}: customers (buyers and renters), channel partners (agents), property
            owners and referral partners. The rules below describe how the apps and website work day to day.
          </p>

          <h2 className={H}>A. Channel partners (agents)</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>A partner code needs an active monthly membership (₹{agentPrimePlanPrice} per month). If a renewal is missed, your listings stay but move to the bottom of the feed and are hidden from customers until you renew.</li>
            <li>Commission earned stays in your wallet. Withdrawals are blocked while your membership is not active.</li>
            <li>Partners list rental properties only. Every listing must be genuine and the photos your own; a company watermark is added automatically.</li>
            <li>You must not bypass the platform to avoid commission, or contact a customer you did not receive through the platform without their consent.</li>
          </ul>

          <h2 className={H}>B. Customers</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>You can browse properties for free. A one-time ₹{unlockPassAmount} fee unlocks full contact details of every property. Each buzzer search for nearby partners costs ₹{unlockPassAmount}.</li>
            <li>Buzzer use is limited to 3 times a day (1 hour apart) and 3 times a week, within 5 km of the area you first searched.</li>
            <li>BUY requirements are handled directly by our company deal team.</li>
            <li>You may replace a partner using &quot;Split Agent&quot;; that partner will not be shown to you again.</li>
          </ul>

          <h2 className={H}>C. Property owners</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Owners cannot list on their own. A verified partner in your area calls you and lists the property under their code. The listing fee is ₹{basicListingFee} per property for 30 days, and the same for each renewal.</li>
          </ul>

          <h2 className={H}>D. Referral Partners</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Referral Partner onboarding is subject to the referral partner agreement you sign. Returns are not guaranteed.</li>
          </ul>

          <h2 className={H}>E. Payments</h2>
          <p>All fees are charged through our payment partner and are non-refundable unless stated otherwise. Taxes (including GST and TDS) apply as required by law.</p>

          <h2 className={H}>F. Disputes</h2>
          <p>
            Commission conflicts and complaints can be raised from the Support page. We aim to audit and resolve them within 2 hours.
            Our decision after audit is final.
          </p>

          <h2 className={H}>G. Suspension</h2>
          <p>We may suspend or remove accounts or listings that are fraudulent, misleading or break these terms.</p>

          <h2 className={H}>H. Contact</h2>
          <p>
            Questions about these terms:{" "}
            <a className="text-brand-700 hover:underline" href={`mailto:${email}`}>
              {email}
            </a>
            . See also our{" "}
            <Link href="/privacy-policy" className="text-brand-700 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
