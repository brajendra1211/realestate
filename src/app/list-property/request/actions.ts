"use server";

import { AuthError } from "next-auth";
import { auth, signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { slugify } from "@/lib/slug";
import { requestOtp, looksLikeEmail, otpWaitMessage, findAccountByPhone } from "@/lib/otp";
import { phoneIsProven } from "@/lib/phoneProof";
import { reverseGeocodePlace, geocodeWithFallback } from "@/lib/geocode";
import { chosenPoint } from "@/lib/places";
import {
  createListingRequest,
  createRequestPaymentOrder,
  confirmRequestPaymentRazorpay,
  rebuzzRequest,
  startOwnerRequest,
  otpIdentifierFor,
  ListingRequestError,
} from "@/lib/listingRequest";

export type RequestFormInput = {
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  password?: string;
  otp?: string;
  phoneProof?: string;
  city: string;
  locality?: string;
  /** The map point of the area chosen from the suggestions. */
  placePoint?: string;
  propertyType?: string;
  purpose?: "RENT" | "SELL";
  referredByAgentCode?: string;
};

function friendly(error: unknown): never {
  if (error instanceof ListingRequestError) throw new Error(error.message);
  throw error;
}

const last10 = (phone: string) => phone.replace(/[^\d]/g, "").slice(-10);

async function uniqueUserSlug(name: string) {
  const base = slugify(name) || "user";
  let slug = base;
  let n = 1;
  while (await prisma.user.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return slug;
}

/** Sends the WhatsApp OTP that proves the owner's number before an account is created. */
export async function sendRequestOtpAction(phone: string) {
  const digits = last10(phone);
  if (digits.length !== 10) throw new Error("Please enter a valid 10-digit mobile number.");
  const taken = await findAccountByPhone(digits);
  if (taken) {
    throw new Error(
      taken.role === "OWNER"
        ? "This number is already registered as an Owner. Please log in, then list your property."
        : "This number is already registered with another account type (buyer, partner or staff). Use a different number for your owner account.",
    );
  }
  const result = await requestOtp(otpIdentifierFor(digits));
  if (!result.sent) throw new Error(result.retryAfter ? otpWaitMessage(result.retryAfter) : "We couldn't send the OTP. Please try again in a minute.");
  return { ok: true as const };
}

/** Accounts that may list a property: owners, and buyers who now want to sell or rent out. */
const canList = (role: string) => role === "OWNER" || role === "BUYER";

/** Sell / Rent Out: the OTP that starts the request. New numbers, owners and buyers are all welcome. */
export async function sendStartOtpAction(phone: string) {
  const digits = last10(phone);
  if (digits.length !== 10) throw new Error("Please enter a valid 10-digit mobile number.");
  const taken = await findAccountByPhone(digits);
  if (taken && !canList(taken.role)) {
    throw new Error("This number is registered as a partner, referral partner or staff account. Use a different number to list your property.");
  }
  const result = await requestOtp(otpIdentifierFor(digits));
  if (!result.sent) throw new Error(result.retryAfter ? otpWaitMessage(result.retryAfter) : "We couldn't send the OTP. Please try again in a minute.");
  return { ok: true as const };
}

export type StartOwnerInput = {
  ownerName: string;
  ownerPhone: string;
  /** Either the OTP code or the proof token from /api/otp/verify. */
  otp?: string;
  phoneProof?: string;
  purpose: "RENT" | "SELL";
  latitude: number;
  longitude: number;
  /** What the owner typed on the Sell / Rent Out card. */
  city?: string;
  locality?: string;
  /** The map point of the area chosen from the suggestions. */
  placePoint?: string;
  propertyType?: string;
  societyName?: string;
  bhk?: number;
  areaSqft?: number;
  landSize?: string;
  expectedPrice?: number;
  propertyStatus?: string;
  /** The partner whose QR the owner scanned. */
  referredByAgentCode?: string;
};

/**
 * Sell / Rent Out in one step: verify the number, create (or sign in) the owner, save the request
 * and ring the nearby partners. No payment and no details from the owner here.
 */
export async function startOwnerRequestAction(form: StartOwnerInput) {
  const session = await auth();
  let userId: string | null = null;
  let digits = last10(form.ownerPhone);
  let name = form.ownerName.trim();
  // A signed-in person's number and name come from their account (the app does not hold the number).
  if (session && canList(session.user.role)) {
    const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true, phone: true } });
    if (me?.phone && last10(me.phone).length === 10) {
      userId = session.user.id;
      digits = last10(me.phone);
      name = me.name || name || "Owner";
    }
  }
  try {
    if (!userId) {
      if (!name || digits.length !== 10) throw new ListingRequestError("Please verify your mobile number: enter your name and 10-digit number.");
      if (!(await phoneIsProven(otpIdentifierFor(digits), digits, form.otp, form.phoneProof))) {
        throw new ListingRequestError("The WhatsApp OTP is not correct or has expired.");
      }
      const existing = await findAccountByPhone(digits);
      if (existing && !canList(existing.role)) {
        throw new ListingRequestError("This number is registered as another account type. Use a different number to list your property.");
      }
      const user =
        existing ??
        (await prisma.user.create({
          data: { name, phone: digits, slug: await uniqueUserSlug(name), role: "OWNER", verified: true },
        }));
      userId = user.id;
      name = (await prisma.user.findUnique({ where: { id: user.id }, select: { name: true } }))?.name || name;
      // Sign the app in with a fresh proof so the owner can follow the request and pay later.
      const { issuePhoneProof } = await import("@/lib/phoneProof");
      try {
        await signIn("owner-proof", { phone: digits, proof: issuePhoneProof(digits), redirect: false });
      } catch (error) {
        if (!(error instanceof AuthError)) throw error;
      }
    }

    // The typed city / locality say where the property is (the owner may not be there); partners around the phone's
    // GPS are rung as well. GPS is also the fallback, and names the area when nothing was typed.
    const typedCity = (form.city ?? "").trim();
    const typedLocality = (form.locality ?? "").trim();
    let latitude = form.latitude;
    let longitude = form.longitude;
    if (typedCity) {
      const found = chosenPoint(form.placePoint) ?? (await geocodeWithFallback([[typedLocality, typedCity].filter(Boolean).join(", "), typedCity]));
      if (found) {
        latitude = found.latitude;
        longitude = found.longitude;
      }
    }
    const place = typedCity ? null : await reverseGeocodePlace(form.latitude, form.longitude);
    const request = await startOwnerRequest({
      userId,
      ownerName: name,
      ownerPhone: digits,
      purpose: form.purpose === "SELL" ? "SELL" : "RENT",
      latitude,
      longitude,
      ownerLatitude: form.latitude,
      ownerLongitude: form.longitude,
      city: typedCity || place?.city || "",
      locality: typedCity ? typedLocality || null : place?.locality ?? null,
      propertyType: form.propertyType?.trim() || null,
      societyName: form.societyName,
      bhk: form.bhk,
      areaSqft: form.areaSqft,
      landSize: form.landSize,
      expectedPrice: form.expectedPrice,
      propertyStatus: form.propertyStatus,
      referredByAgentCode: form.referredByAgentCode,
    });
    return { ok: true as const, requestId: request.id, statusToken: request.statusToken, existing: request.existing };
  } catch (error) {
    if (error instanceof ListingRequestError) return { ok: false as const, error: error.message };
    throw error;
  }
}

/** After the partner verified the property: the owner pays the listing plan. */
export async function payVerifiedRequestAction(requestId: string, statusToken: string) {
  await assertToken(requestId, statusToken);
  try {
    const { request, order, keyId } = await createRequestPaymentOrder(requestId);
    if (!order || !keyId) throw new ListingRequestError("Online payment is not set up yet. Please try again later.");
    return { ok: true as const, amount: request.amount, order, keyId };
  } catch (error) {
    friendly(error);
  }
}

type StartResult =
  | { ok: true; requestId: string; statusToken: string; amount: number; order: { id: string; amount: number; currency: string }; keyId: string }
  | { ok: false; registered: boolean; error: string };

/**
 * Step 1+2: verify the number (OTP), create the owner's account, save the request, then open Razorpay.
 * There is no unpaid path. Logged-in owners skip the account part.
 */
export async function startListingRequestAction(form: RequestFormInput): Promise<StartResult> {
  const session = await auth();
  let userId = session && session.user.role === "OWNER" ? session.user.id : null;
  let registered = false;

  try {
    if (!userId) {
      const email = (form.ownerEmail ?? "").trim().toLowerCase();
      const password = form.password ?? "";
      const name = form.ownerName.trim();
      if (!name || last10(form.ownerPhone).length !== 10) throw new ListingRequestError("Please enter your name and a valid 10-digit mobile number.");
      if (!looksLikeEmail(email)) throw new ListingRequestError("Please enter a valid email address.");
      if (password.length < 8) throw new ListingRequestError("Choose a password of at least 8 characters.");
      if (await prisma.user.findUnique({ where: { email } })) {
        throw new ListingRequestError("This email is already registered. Please log in, then list your property.");
      }
      if (await findAccountByPhone(last10(form.ownerPhone))) {
        throw new ListingRequestError("This number is already registered. Please log in, or use a different number for your owner account.");
      }
      if (!(await phoneIsProven(otpIdentifierFor(form.ownerPhone), last10(form.ownerPhone), form.otp, form.phoneProof))) {
        throw new ListingRequestError("The WhatsApp OTP is not correct or has expired.");
      }

      const user = await prisma.user.create({
        data: {
          name,
          email,
          phone: last10(form.ownerPhone),
          slug: await uniqueUserSlug(name),
          passwordHash: await hashPassword(password),
          role: "OWNER",
          verified: true, // the mobile number was OTP-verified above
        },
      });
      userId = user.id;
      registered = true;
      try {
        await signIn("credentials", { email, password, redirect: false });
      } catch (error) {
        if (!(error instanceof AuthError)) throw error;
      }
    }

    const request = await createListingRequest({ ...form, userId });
    const { order, keyId } = await createRequestPaymentOrder(request.id);
    if (!order || !keyId) throw new ListingRequestError("Online payment is not set up yet. Please try again later.");
    return { ok: true, requestId: request.id, statusToken: request.statusToken, amount: request.amount, order, keyId };
  } catch (error) {
    if (error instanceof ListingRequestError) return { ok: false, registered, error: error.message };
    throw error;
  }
}

async function assertToken(requestId: string, statusToken: string) {
  const r = await prisma.listingRequest.findUnique({ where: { id: requestId }, select: { statusToken: true } });
  if (!r || r.statusToken !== statusToken) throw new Error("Request not found.");
}

export async function verifyRequestPaymentAction(
  requestId: string,
  statusToken: string,
  orderId: string,
  paymentId: string,
  signature: string,
) {
  await assertToken(requestId, statusToken);
  try {
    const request = await confirmRequestPaymentRazorpay(requestId, orderId, paymentId, signature);
    // The new flow publishes the verified listing right after payment; the old web flow still ends with the details form.
    const legacyDetails = request.status === "DETAILS_PENDING";
    return { ok: true as const, next: legacyDetails ? ("details" as const) : ("status" as const), formToken: request.formToken };
  } catch (error) {
    friendly(error);
  }
}

/** The owner buzzes the partners in range again (no extra payment) while nobody has accepted. */
export async function rebuzzAction(requestId: string, statusToken: string) {
  await assertToken(requestId, statusToken);
  try {
    const reached = await rebuzzRequest(requestId);
    return { ok: true as const, reached };
  } catch (error) {
    // Returned, not thrown: the live site hides the text of a thrown error.
    if (error instanceof ListingRequestError) return { ok: false as const, error: error.message };
    throw error;
  }
}
