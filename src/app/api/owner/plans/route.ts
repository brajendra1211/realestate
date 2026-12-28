import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/site-settings";

// Public: the one owner plan. A list, because the app reads a list of plans.
export async function GET() {
  const s = await getSiteSettings();
  return NextResponse.json({
    plans: [{ id: "BASIC", name: "Listing plan", price: s.basicListingFee, months: 1 }],
  });
}
