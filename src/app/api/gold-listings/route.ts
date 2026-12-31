import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { geocodeWithFallback } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import {
  createGoldListingOrder,
  GoldListingServiceError,
  type CreateGoldListingInput,
} from "@/lib/goldListing";
import { stdFieldsFromJson } from "@/lib/propertyTypeSpec";

export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const coords = chosenPoint(body.placePoint) ?? (await geocodeWithFallback([body.address, body.locality, body.city]));
  if (!coords) return NextResponse.json({ error: "noLocation" }, { status: 400 });

  const input: CreateGoldListingInput = {
    buyerId: session.user.id,
    referredByAgentCode: body.referredByAgentCode ? String(body.referredByAgentCode) : null,
    title: String(body.title ?? ""),
    description: String(body.description ?? ""),
    listingType: body.listingType,
    propertyType: body.propertyType,
    ...stdFieldsFromJson(body),
    price: Number(body.price),
    city: String(body.city ?? ""),
    locality: body.locality ? String(body.locality) : null,
    latitude: coords.latitude,
    longitude: coords.longitude,
    exactAddress: String(body.address ?? ""),
    amenities: body.amenities ? String(body.amenities) : null,
    videoUrl: body.videoUrl ? String(body.videoUrl) : null,
    images: Array.isArray(body.images) ? body.images.map(String) : [],
  };

  try {
    const { order, keyId } = await createGoldListingOrder(input);
    if (!order || !keyId) {
      return NextResponse.json({ error: "paymentUnavailable" }, { status: 503 });
    }
    return NextResponse.json({ order, keyId, input }, { status: 201 });
  } catch (error) {
    if (error instanceof GoldListingServiceError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Creating gold listing failed", error);
    return NextResponse.json({ error: "Failed to submit listing" }, { status: 500 });
  }
}
