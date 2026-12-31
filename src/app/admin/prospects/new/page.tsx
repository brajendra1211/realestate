import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { auth } from "@/auth";
import { AdminPage, btnGhost, btnPrimary, inputCls } from "@/components/admin/ui";
import { PlaceInput, PlacePoint } from "@/components/forms/PlaceInput";
import { geocodeWithFallback } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import { joinLink, partnersNear } from "@/lib/prospects";
import { getSiteSettings } from "@/lib/site-settings";
import { GivePartner } from "./GivePartner";

type SearchParams = Promise<{ place?: string; placePoint?: string }>;

/** Somebody called the office to become a Channel Partner: find the partners near them and hand the person over. */
export default async function NewPartnerCallPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (session?.user.role !== "ADMIN") redirect("/login");
  const params = await searchParams;
  const place = (params.place ?? "").trim().slice(0, 200);
  const point = place ? (chosenPoint(params.placePoint) ?? (await geocodeWithFallback(place.split(",")))) : null;
  const [partners, { siteName }] = await Promise.all([point ? partnersNear(point) : null, getSiteSettings()]);

  return (
    <AdminPage
      title="A new partner called"
      description="Search where they live or work, choose a Channel Partner nearby, and give them this person. The partner calls them and registers them with their own reference."
      actions={
        <Link href="/admin/prospects" className={btnGhost}>
          <ArrowLeft className="h-4 w-4" /> All leads
        </Link>
      }
    >
      <form className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor="place" className="mb-1 block text-xs font-semibold text-slate-500">
            Location of the new partner
          </label>
          <PlaceInput key={place} id="place" name="place" whole required defaultValue={place} foundText="Location found. Press Search." placeholder="Area, sector or city" className={inputCls} />
          <PlacePoint />
        </div>
        <button className={`${btnPrimary} mt-5`}>
          <Search className="h-4 w-4" /> Search
        </button>
      </form>

      {place && <GivePartner key={place} place={place} partners={partners} siteName={siteName} joinLink={joinLink(null)} />}
    </AdminPage>
  );
}
