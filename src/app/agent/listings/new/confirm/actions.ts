"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import {
  createAgentListing as createAgentListingService,
  ListingServiceError,
  type CreateAgentListingInput,
} from "@/lib/listing";
import { typeDetailsFromFormData } from "@/lib/propertyTypeSpec";
import { createSelfListing, SelfListingError } from "@/lib/selfListing";

function listingInputFromForm(formData: FormData, listingType: "SALE" | "RENT"): CreateAgentListingInput {
  const masterPropertyId = String(formData.get("masterPropertyId") ?? "").trim() || null;
  const city = String(formData.get("city") ?? "").trim();
  const locality = String(formData.get("locality") ?? "").trim();
  const latitude = Number(formData.get("latitude"));
  const longitude = Number(formData.get("longitude"));
  const images = formData.getAll("imageUrls").map(String).filter(Boolean);

  return {
    masterPropertyId,
    city,
    locality,
    latitude,
    longitude,
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    listingType,
    propertyType: String(
      formData.get("propertyType") ?? "APARTMENT"
    ) as CreateAgentListingInput["propertyType"],
    commercialSubtype: String(formData.get("commercialSubtype") ?? "").trim() || null,
    pgGender: String(formData.get("pgGender") ?? "").trim() || null,
    pgSharing: String(formData.get("pgSharing") ?? "").trim() || null,
    foodIncluded: formData.get("foodIncluded") === "on" || formData.get("foodIncluded") === "true",
    furnishing: String(formData.get("furnishing") ?? "").trim() || null,
    floorNumber: formData.get("floorNumber") ? Number(formData.get("floorNumber")) : null,
    totalFloors: formData.get("totalFloors") ? Number(formData.get("totalFloors")) : null,
    carpetAreaSqft: formData.get("carpetAreaSqft") ? Number(formData.get("carpetAreaSqft")) : null,
    superAreaSqft: formData.get("superAreaSqft") ? Number(formData.get("superAreaSqft")) : null,
    facingDirection: String(formData.get("facingDirection") ?? "").trim() || null,
    maintenanceCharges: formData.get("maintenanceCharges") ? Number(formData.get("maintenanceCharges")) : null,
    securityDeposit: formData.get("securityDeposit") ? Number(formData.get("securityDeposit")) : null,
    bachelorFriendly: formData.get("bachelorFriendly") !== "off" && formData.get("bachelorFriendly") !== "false",
    societyName: String(formData.get("societyName") ?? "").trim() || null,
    typeDetails: typeDetailsFromFormData(formData),
    bedrooms: formData.get("bedrooms") ? Number(formData.get("bedrooms")) : null,
    bathrooms: formData.get("bathrooms") ? Number(formData.get("bathrooms")) : null,
    areaSqft: formData.get("areaSqft") ? Number(formData.get("areaSqft")) : null,
    price: Number(formData.get("price") ?? 0),
    exactAddress: String(formData.get("exactAddress") ?? ""),
    // Checkbox grid, not free text — multiple "amenities" entries, so
    // .get() (first value only) would silently drop everything past the
    // first checked box. Matches the comma-separated format the listing
    // detail page already splits on (src/app/listings/[slug]/page.tsx).
    amenities: formData
      .getAll("amenities")
      .map(String)
      .map((v) => v.trim())
      .filter(Boolean)
      .join(", "),
    videoUrl: String(formData.get("videoUrl") ?? "").trim() || null,
    images,
  };
}

export type SubmitAgentListingState = { error?: string; redirectTo?: string };

export async function submitAgentListing(
  _prevState: SubmitAgentListingState,
  formData: FormData
): Promise<SubmitAgentListingState> {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED") {
    return { error: "notPrime" };
  }

  try {
    await createAgentListingService(agent.id, listingInputFromForm(formData, "RENT"));
  } catch (error) {
    if (error instanceof ListingServiceError) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath("/agent/listings");
  return { redirectTo: "/agent/listings?saved=1" };
}

/** "Self Property Sell & Rent Out": the partner's own listing, any type, Sell or Rent; saved hidden, then paid. */
export async function submitSelfListing(
  _prevState: SubmitAgentListingState,
  formData: FormData
): Promise<SubmitAgentListingState> {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED") return { error: "notPrime" };

  const listingType = formData.get("listingType") === "SALE" ? "SALE" : "RENT";
  let id: string;
  try {
    const input = listingInputFromForm(formData, listingType);
    input.listingPlan = formData.get("listingPlan") === "GOLD" ? "GOLD" : "BASIC";
    id = (await createSelfListing(agent.id, input)).id;
  } catch (error) {
    if (error instanceof ListingServiceError || error instanceof SelfListingError) return { error: error.message };
    throw error;
  }
  revalidatePath("/agent/self-listing");
  return { redirectTo: `/agent/self-listing/${id}/pay` };
}
