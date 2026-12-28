import { NextResponse } from "next/server";
import { findPlace, suggestPlaces } from "@/lib/places";

// Public on purpose: partners and owners type their address before they have an account.
// shortcut: counted per server process and IP; the daily quota on the Google key is what really caps the bill.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 600; // about 60 addresses; one mobile network IP is shared by many people
const seen = new Map<string, { count: number; until: number }>();

function limited(ip: string) {
  const now = Date.now();
  const entry = seen.get(ip);
  if (entry && entry.until > now) return ++entry.count > MAX_PER_WINDOW;
  if (seen.size > 5000) seen.clear();
  seen.set(ip, { count: 1, until: now + WINDOW_MS });
  return false;
}

// ?q=<typed text>&city=<typed city> lists suggestions; ?id=<suggestion id> returns the chosen one's details.
export async function GET(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  return NextResponse.json(id ? await findPlace(id) : await suggestPlaces(params.get("q") ?? "", params.get("city") ?? ""));
}
