import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { looksLikeEmail } from "@/lib/otp";

// The signed-in owner's (or buyer's) own details, shown on the app's "My property" screen.
// The mobile number is the OTP-verified login, so it is shown but not editable here.
async function me() {
  const session = await auth();
  if (!session || (session.user.role !== "OWNER" && session.user.role !== "BUYER")) return null;
  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, phone: true, email: true, createdAt: true, identity: { select: { address: true } } },
  });
}

export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const properties = await prisma.listingRequest.count({ where: { userId: user.id, status: { not: "CANCELLED" } } });
  return NextResponse.json({
    name: user.name,
    phone: user.phone,
    email: user.email,
    address: user.identity?.address ?? null,
    memberSince: user.createdAt.toISOString(),
    properties,
  });
}

export async function PUT(request: Request) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim().slice(0, 80);
  const email = String(body?.email ?? "").trim().toLowerCase().slice(0, 120);
  const address = String(body?.address ?? "").trim().slice(0, 300);
  if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (email && !looksLikeEmail(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (email && (await prisma.user.findFirst({ where: { email, id: { not: user.id } }, select: { id: true } }))) {
    return NextResponse.json({ error: "This email is already used by another account." }, { status: 400 });
  }
  // An email that is already set is never removed: it may be how the person logs in.
  await prisma.user.update({ where: { id: user.id }, data: { name, email: email || user.email } });
  await prisma.userIdentity.upsert({
    where: { userId: user.id },
    update: { address: address || null },
    create: { userId: user.id, address: address || null },
  });
  return NextResponse.json({ ok: true });
}
