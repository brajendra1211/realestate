import { NextResponse } from "next/server";

/** Renewing is paid now (/api/agent/self-listings/[id]/order). App versions from before that still call this one. */
export async function POST() {
  return NextResponse.json(
    { error: "Renewing a listing is paid now. Please update the app, or open My Listings on the website to pay and renew." },
    { status: 402 },
  );
}
