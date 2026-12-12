import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getAgentByUserId } from "@/lib/agent";
import { findNearbyMasterProperties } from "@/lib/masterProperty";
import { getSelfListingPlans } from "@/lib/selfListing";
import { ConfirmListingForm } from "@/app/agent/listings/new/confirm/ConfirmListingForm";

type SearchParams = Promise<{ city?: string; locality?: string; address?: string; lat?: string; lng?: string }>;

export default async function SelfListingDetailsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED") redirect("/agent/self-listing");

  const { city, locality, address, lat, lng } = await searchParams;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!city || !Number.isFinite(latitude) || !Number.isFinite(longitude)) redirect("/agent/self-listing/new");

  const [candidates, amenityOptions, plans] = await Promise.all([
    findNearbyMasterProperties(city, latitude, longitude),
    prisma.amenity.findMany({ orderBy: { order: "asc" } }),
    getSelfListingPlans(),
  ]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Self Property: Sell or Rent Out</h1>
      <p className="mt-1 text-sm text-slate-500">Step 2 of 3: property details and payment plan. You pay on the next step.</p>
      <ConfirmListingForm
        mode="self"
        plans={plans}
        city={city}
        locality={locality}
        address={address}
        latitude={latitude}
        longitude={longitude}
        candidates={candidates}
        amenityOptions={amenityOptions}
      />
    </div>
  );
}
