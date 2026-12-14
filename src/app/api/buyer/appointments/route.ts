import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { AppointmentServiceError, getAppointmentsForBuyer, scheduleBuyerMeeting } from "@/lib/appointment";

export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const appointments = await getAppointmentsForBuyer(session.user.id);
  return NextResponse.json(appointments);
}

// "Schedule meeting" next to Book now: { listingId, scheduledAt (ISO) }.
export async function POST(request: Request) {
  const session = await auth();
  if (!session || session.user.role !== "BUYER") {
    return NextResponse.json({ error: "Please sign in as a buyer to schedule a meeting." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  try {
    const meeting = await scheduleBuyerMeeting({
      buyerId: session.user.id,
      listingId: String(body?.listingId ?? ""),
      scheduledAt: new Date(String(body?.scheduledAt ?? "")),
    });
    return NextResponse.json({ id: meeting.id, bookingCode: meeting.bookingCode, scheduledAt: meeting.scheduledAt }, { status: 201 });
  } catch (e) {
    if (e instanceof AppointmentServiceError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
