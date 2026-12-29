import { GoldListingForm } from "@/components/GoldListingForm";
import { splitListingFee } from "@/lib/commission";
import { getSiteSettings } from "@/lib/site-settings";

export default async function GoldListingPage() {
  const settings = await getSiteSettings();
  const { fee, agent } = splitListingFee(settings.basicListingFee, settings);
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">List your property yourself</h1>
      <p className="mt-1 text-sm text-slate-500">
        Pay ₹{fee} and list your property directly for 30 days. It goes through a quick moderation
        check, then every channel partner within 1–5 km sees it and works on finding you
        buyers or tenants.
      </p>
      <div className="mt-6">
        <GoldListingForm fee={fee} partnerShare={agent} />
      </div>
    </div>
  );
}
