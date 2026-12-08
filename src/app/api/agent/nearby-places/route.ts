import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { amenityEmoji, getNearbyAmenities } from "@/lib/amenityLookup";

// Shows the partner what the listing will say is nearby (mall, school, metro, ...) while filling the form.
// The listing itself looks these up again when it is saved.
export async function GET(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const q = new URL(request.url).searchParams;
  const latitude = Number(q.get("lat") ?? NaN);
  const longitude = Number(q.get("lng") ?? NaN);
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    return NextResponse.json({ error: "Location is required" }, { status: 400 });
  }
  const places = await getNearbyAmenities(latitude, longitude);
  return NextResponse.json({ places: places.map((p) => ({ ...p, emoji: amenityEmoji(p.category) })) });
}
