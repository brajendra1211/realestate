"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { geocodeWithFallback } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import { joinAddress } from "@/lib/joinAddress";

export type SearchMasterPropertyState = { error?: string; redirectTo?: string };

export async function searchMasterProperty(
  _prevState: SearchMasterPropertyState,
  formData: FormData
): Promise<SearchMasterPropertyState> {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED") {
    return { error: "notPrime" };
  }

  const city = String(formData.get("city") ?? "").trim();
  const locality = String(formData.get("locality") ?? "").trim();
  const address = joinAddress(formData.get("address"), formData.get("location"));

  if (!city || !address) {
    return { error: "validation" };
  }

  // Exact house/shop-level addresses rarely resolve on Nominatim's first
  // try — geocodeWithFallback progressively drops down to locality/city
  // instead of failing outright, same fix already applied to agent shop
  // registration and the listing dedup-search (src/lib/geocode.ts).
  const coords = chosenPoint(formData.get("placePoint")) ?? (await geocodeWithFallback([address, locality, city]));
  if (!coords) {
    return { error: "geocode" };
  }

  const params = new URLSearchParams({
    city,
    locality,
    address,
    lat: String(coords.latitude),
    lng: String(coords.longitude),
  });
  return { redirectTo: `/agent/self-listing/new/details?${params.toString()}` };
}
