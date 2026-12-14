"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { requestOtp } from "@/lib/otp";

export type BuyerVerifyState = { error?: string; redirectTo?: string };

// A number just verified from a property page rings that property's partner. Never blocks the sign-in.
async function buzzForListingPage(identifier: string, next: string) {
  const slug = next.match(/^\/listings\/([^/?#]+)/)?.[1];
  if (!slug) return;
  try {
    const { prisma } = await import("@/lib/prisma");
    const { looksLikeEmail } = await import("@/lib/otp");
    const { getListingBySlug } = await import("@/lib/listing");
    const { ringListingBuzzer } = await import("@/lib/buyerInterest");
    const buyer = await prisma.user.findFirst({
      where: looksLikeEmail(identifier)
        ? { email: identifier, role: "BUYER" }
        : { phone: { endsWith: identifier.replace(/\D/g, "").slice(-10) }, role: "BUYER" },
      select: { id: true, phone: true },
    });
    const listing = await getListingBySlug(slug);
    // The partner calls the buyer back, so there has to be a number.
    if (!buyer?.phone || !listing) return;
    await ringListingBuzzer({ id: buyer.id, role: "BUYER" }, listing.id);
  } catch (e) {
    console.error("buzz after verification failed", e);
  }
}

export async function verifyBuyerOtp(
  _prevState: BuyerVerifyState,
  formData: FormData
): Promise<BuyerVerifyState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const otp = String(formData.get("otp") ?? "").trim();
  const next = String(formData.get("next") ?? "").trim();
  let redirectTarget = next.startsWith("/") && next !== "/" && next !== "/login" && next !== "/buyer/dashboard" ? next : "";

  if (!redirectTarget) {
    const { prisma } = await import("@/lib/prisma");
    const { looksLikeEmail, phoneDigitsMatch } = await import("@/lib/otp");
    const isEmail = looksLikeEmail(identifier);
    let user = isEmail
      ? await prisma.user.findUnique({ where: { email: identifier } })
      : null;
    if (!user && !isEmail) {
      const candidates = await prisma.user.findMany({ where: { phone: { not: null } } });
      user = candidates.find((u) => phoneDigitsMatch(u.phone, identifier)) ?? null;
    }

    if (user) {
      switch (user.role) {
        case "ADMIN":
        case "SUBADMIN":
          redirectTarget = "/admin";
          break;
        case "AGENT":
          redirectTarget = "/agent/dashboard";
          break;
        case "INVESTOR":
          redirectTarget = "/investor/dashboard";
          break;
        case "OWNER":
          redirectTarget = "/dashboard";
          break;
        case "BUYER":
        default:
          redirectTarget = "/buyer/dashboard";
          break;
      }
    } else {
      redirectTarget = "/buyer/dashboard";
    }
  }

  if (!identifier || !otp) return { error: "required" };

  try {
    const redirectTo = await signIn("buyer-otp", {
      identifier,
      otp,
      name: String(formData.get("name") ?? "").trim(),
      redirect: false,
      redirectTo: redirectTarget,
    });
    await buzzForListingPage(identifier, next);
    return { redirectTo: typeof redirectTo === "string" ? redirectTo : redirectTarget };
  } catch (error) {
    if (error instanceof AuthError) return { error: "invalid" };
    throw error;
  }
}

export async function resendBuyerOtp(
  _prevState: BuyerVerifyState,
  formData: FormData
): Promise<BuyerVerifyState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const next = String(formData.get("next") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const nextQuery = (next.startsWith("/") ? `&next=${encodeURIComponent(next)}` : "") + (name ? `&name=${encodeURIComponent(name)}` : "");
  if (!identifier) return { redirectTo: "/buyer/login" };

  const result = await requestOtp(identifier);
  if (!result.sent) {
    return { redirectTo: `/buyer/login?error=send&identifier=${encodeURIComponent(identifier)}${nextQuery}` };
  }

  return {
    redirectTo: `/buyer/verify?identifier=${encodeURIComponent(result.identifier)}&channel=${result.channel}&resent=1${nextQuery}`,
  };
}
