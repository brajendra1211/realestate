import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requestOtp, verifyOtp, normalizeIdentifier, findAccountByPhone, otpWaitMessage } from "@/lib/otp";
import { signChatIdentity } from "@/lib/chatIdentity";

// Phone-OTP identification for the Guddy AI chat widget only — never a real
// site login. See src/lib/chatIdentity.ts. Admin/staff accounts can't use
// this (there's nothing role-appropriate for Guddy to tell them, and it
// keeps the surface limited to the four customer-facing roles).
const VERIFIABLE_ROLES = new Set(["AGENT", "OWNER", "BUYER", "INVESTOR"]);

const RATE_LIMIT = 8;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT;
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Too many attempts — please wait a few minutes and try again." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const step = body?.step;
  const phone = normalizeIdentifier(String(body?.phone ?? ""));
  if (phone.length < 10) {
    return NextResponse.json({ error: "Enter a valid 10-digit mobile number." }, { status: 400 });
  }

  const account = await findAccountByPhone(phone.slice(-10));
  if (!account || !VERIFIABLE_ROLES.has(account.role)) {
    return NextResponse.json({ error: "No account found for this number." }, { status: 404 });
  }

  if (step === "request") {
    const result = await requestOtp(phone);
    if (result.retryAfter) return NextResponse.json({ error: otpWaitMessage(result.retryAfter) }, { status: 429 });
    if (!result.sent) return NextResponse.json({ error: "Couldn't send the code. Please try again shortly." }, { status: 502 });
    return NextResponse.json({ ok: true });
  }

  if (step === "confirm") {
    const code = String(body?.code ?? "").trim();
    if (!code) return NextResponse.json({ error: "Enter the code." }, { status: 400 });

    const valid = await verifyOtp(phone, code);
    if (!valid) return NextResponse.json({ error: "Incorrect or expired code." }, { status: 401 });

    const user = await prisma.user.findUnique({ where: { id: account.id }, select: { name: true } });
    const token = signChatIdentity({ userId: account.id, role: account.role });
    return NextResponse.json({ ok: true, token, name: user?.name ?? null });
  }

  return NextResponse.json({ error: "Invalid request." }, { status: 400 });
}
