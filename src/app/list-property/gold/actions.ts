"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { geocodeWithFallback } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import {
  createGoldListingOrder,
  verifyAndCreateGoldListing,
  GoldListingServiceError,
  type CreateGoldListingInput,
} from "@/lib/goldListing";

export type GoldListingFormInput = Omit<
  CreateGoldListingInput,
  "buyerId" | "latitude" | "longitude" | "exactAddress"
> & {
  address: string;
  /** The map point of the address chosen from the suggestions. */
  placePoint?: string;
};

async function requireBuyer() {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    redirect(`/buyer/login?next=${encodeURIComponent("/list-property/gold")}`);
  }
  return session;
}

// Customers don't go through the agent's two-step dedup-search — "system
// auto-assigns a Master Property ID" (§3.4) — so geocoding happens inline,
// right before payment, instead of a separate confirm step.
export async function submitGoldListingAction(form: GoldListingFormInput) {
  const session = await requireBuyer();

  const coords = chosenPoint(form.placePoint) ?? (await geocodeWithFallback([form.address, form.locality, form.city]));
  if (!coords) {
    throw new Error("Couldn't locate that address. Check it and try again.");
  }

  const input: CreateGoldListingInput = {
    buyerId: session.user.id,
    referredByAgentCode: form.referredByAgentCode,
    title: form.title,
    description: form.description,
    listingType: form.listingType,
    propertyType: form.propertyType,
    bedrooms: form.bedrooms,
    bathrooms: form.bathrooms,
    areaSqft: form.areaSqft,
    carpetAreaSqft: form.carpetAreaSqft,
    floorNumber: form.floorNumber,
    totalFloors: form.totalFloors,
    furnishing: form.furnishing,
    facingDirection: form.facingDirection,
    societyName: form.societyName,
    maintenanceCharges: form.maintenanceCharges,
    securityDeposit: form.securityDeposit,
    bachelorFriendly: form.bachelorFriendly,
    pgGender: form.pgGender,
    pgSharing: form.pgSharing,
    foodIncluded: form.foodIncluded,
    commercialSubtype: form.commercialSubtype,
    typeDetails: form.typeDetails,
    price: form.price,
    city: form.city,
    locality: form.locality,
    latitude: coords.latitude,
    longitude: coords.longitude,
    exactAddress: form.address,
    amenities: form.amenities,
    videoUrl: form.videoUrl,
    images: form.images,
  };

  const { order, keyId } = await createGoldListingOrder(input);
  if (!order || !keyId) {
    throw new Error("Payment isn't available right now. Please try again shortly.");
  }
  return { order, keyId, input };
}

export async function verifyGoldListingPaymentAction(
  input: CreateGoldListingInput,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
) {
  await requireBuyer();

  try {
    const listing = await verifyAndCreateGoldListing(input, razorpayOrderId, razorpayPaymentId, razorpaySignature);
    return { slug: listing.slug };
  } catch (error) {
    if (error instanceof GoldListingServiceError) {
      throw new Error("Payment verification failed. Contact support if you were charged.");
    }
    throw error;
  }
}
