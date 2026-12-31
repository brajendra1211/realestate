import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { listNotifications, markNotificationsRead, unreadCount } from "@/lib/notifications";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** The signed-in person's notifications; with ?count=1 only how many are new (the red dot). */
export async function GET(request: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, role } = session.user;
  if (new URL(request.url).searchParams.has("count")) return NextResponse.json({ unread: await unreadCount(id) }, noStore);
  const at = new Date().toISOString();
  return NextResponse.json({ at, items: await listNotifications(id, role) }, noStore);
}

/** The list was opened: { at } is the time it was loaded. */
export async function POST(request: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { at?: unknown } | null;
  const at = new Date(String(body?.at ?? ""));
  if (Number.isNaN(at.getTime())) return NextResponse.json({ error: "Invalid time" }, { status: 400 });
  await markNotificationsRead(session.user.id, at);
  return NextResponse.json({ ok: true });
}
