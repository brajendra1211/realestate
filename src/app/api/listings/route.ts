import { NextResponse } from "next/server";
import { getPublicListings, publicListing } from "@/lib/listing";
import { getWebsiteListings } from "@/lib/websiteListings";
import { propertyStatusOf } from "@/lib/propertyTypeSpec";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const city = url.searchParams.get("city") ?? undefined;
  const listingTypeParam = url.searchParams.get("listingType");
  const listingType = listingTypeParam === "SALE" || listingTypeParam === "RENT" ? listingTypeParam : undefined;

  const [agentListings, websiteListings] = await Promise.all([
    getPublicListings({ city, listingType }),
    getWebsiteListings({ city, listingType }),
  ]);
  // propertyStatus (READY_TO_MOVE / UNDER_CONSTRUCTION / NEW_LAUNCH) lets the app filter Buy results by it.
  const withStatus = agentListings.map((l) => ({ ...publicListing(l), propertyStatus: propertyStatusOf((l as { typeDetails?: unknown }).typeDetails) }));
  return NextResponse.json([...withStatus, ...websiteListings]);
}
