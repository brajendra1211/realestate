import { NextResponse } from "next/server";
import { startOwnerRequestAction, type StartOwnerInput } from "@/app/list-property/request/actions";

const wholeNumber = (value: unknown, max: number) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 && n <= max ? n : undefined;
};

// Mobile app (Sell / Rent Out): verify the number, sign the owner in and ring the nearby partners.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as StartOwnerInput | null;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    const result = await startOwnerRequestAction({
      ownerName: String(body.ownerName ?? ""),
      ownerPhone: String(body.ownerPhone ?? ""),
      otp: body.otp ? String(body.otp) : undefined,
      phoneProof: body.phoneProof ? String(body.phoneProof) : undefined,
      purpose: body.purpose === "SELL" ? "SELL" : "RENT",
      latitude: Number(body.latitude),
      longitude: Number(body.longitude),
      city: body.city ? String(body.city) : undefined,
      locality: body.locality ? String(body.locality) : undefined,
      placePoint: body.placePoint,
      propertyType: body.propertyType ? String(body.propertyType).slice(0, 30) : undefined,
      societyName: body.societyName ? String(body.societyName).slice(0, 120) : undefined,
      bhk: wholeNumber(body.bhk, 10),
      areaSqft: wholeNumber(body.areaSqft, 100_000_000),
      landSize: body.landSize ? String(body.landSize).slice(0, 40) : undefined,
      expectedPrice: wholeNumber(body.expectedPrice, 2_000_000_000),
      propertyStatus: typeof body.propertyStatus === "string" ? body.propertyStatus : undefined,
      referredByAgentCode: body.referredByAgentCode ? String(body.referredByAgentCode).slice(0, 40) : undefined,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Something went wrong." }, { status: 500 });
  }
}
