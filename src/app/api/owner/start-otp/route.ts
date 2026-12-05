import { NextResponse } from "next/server";
import { sendStartOtpAction } from "@/app/list-property/request/actions";

// Mobile app (Sell / Rent Out): WhatsApp OTP for a new or existing owner number.
export async function POST(request: Request) {
  const { phone } = (await request.json().catch(() => ({}))) as { phone?: string };
  try {
    return NextResponse.json(await sendStartOtpAction(String(phone ?? "")));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not send the OTP." }, { status: 400 });
  }
}
