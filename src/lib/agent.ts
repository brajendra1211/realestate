import { canAutoCredit } from "@/lib/commissionMode";
import { prisma } from "@/lib/prisma";
import { tellAdmins } from "@/lib/notifications";
import { withEarningSource } from "@/lib/earningSource";
import { hashPassword } from "@/lib/password";
import { slugify } from "@/lib/slug";
import { notifyUser } from "@/lib/notify";
import { generateAgentCode } from "@/lib/codes";
import { geocodeWithFallback } from "@/lib/geocode";
import { indexAgentLocation } from "@/lib/agentGeo";
import { getSiteSettings } from "@/lib/site-settings";
import { ageFromDob, upper, validateKycFields, isValidMobile, isPhoneInUse, normalizePhone } from "@/lib/validators";
import { requestOtp, normalizeIdentifier, otpWaitMessage } from "@/lib/otp";
import { phoneIsProven } from "@/lib/phoneProof";
import type { AgentDocumentType, AgentProfile, Prisma } from "@/generated/prisma";
import { chosenPoint } from "@/lib/places";

export class AgentServiceError extends Error {}

async function uniqueAgentUserSlug(name: string) {
  const base = slugify(name) || "agent";
  let slug = base;
  let suffix = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.user.findUnique({ where: { slug } });
    if (!existing) return slug;
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
}

export type AgentDocumentInput = {
  type: AgentDocumentType;
  url: string;
};

export type AgentApplicationInput = {
  name: string;
  email: string;
  phone?: string | null;
  alternatePhone?: string | null;
  whatsappNumber?: string | null;
  age?: number | null;
  dateOfBirth?: Date | null;
  panNumber?: string | null;
  panCardUrl?: string | null;
  aadhaarNumber?: string | null;
  aadhaarFrontUrl?: string | null;
  aadhaarBackUrl?: string | null;
  website?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankName?: string | null;
  bankBranch?: string | null;
  cancelledChequeUrl?: string | null;
  password: string;
  shopName: string;
  shopAddress: string;
  city: string;
  /** Sent when the address was chosen from the suggestions (see src/lib/places.ts). */
  placePoint?: unknown;
  yearsExperience?: number | null;
  staffCount?: number | null;
  reraNumber?: string | null;
  gstNumber?: string | null;
  documents?: AgentDocumentInput[];
  referredByAgentCode?: string | null;
  /** WhatsApp OTP for the mobile number (required). */
  otp?: string | null;
  /** Proof from POST /api/otp/verify (the number was already OTP-verified on an earlier step). */
  phoneProof?: string | null;
};

/** The OTP identifier for a registering partner: the last 10 digits of the mobile. */
export const registrationOtpId = (phone: string) => normalizeIdentifier(normalizePhone(phone));

/** Sends the WhatsApp OTP that proves the mobile number before the partner account is created. */
export async function sendAgentRegistrationOtp(phone: string) {
  if (!isValidMobile(phone)) throw new AgentServiceError("invalidPhone");
  if (await isPhoneInUse(phone)) throw new AgentServiceError("phoneInUse");
  const result = await requestOtp(registrationOtpId(phone));
  if (!result.sent) throw new AgentServiceError(result.retryAfter ? otpWaitMessage(result.retryAfter) : "otpSendFailed");
  return { channel: result.channel };
}

export async function submitAgentApplication(input: AgentApplicationInput) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  if (!name || !email || input.password.length < 8) {
    throw new AgentServiceError("validation");
  }
  if (!input.shopName.trim() || !input.shopAddress.trim() || !input.city.trim()) {
    throw new AgentServiceError("shopDetails");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AgentServiceError("duplicate");
  }

  const kycError = await validateKycFields({
    name,
    phone: input.phone ?? "",
    dateOfBirth: input.dateOfBirth ?? null,
    bankAccountName: input.bankAccountName,
    bankAccountNumber: input.bankAccountNumber,
  });
  if (kycError) throw new AgentServiceError(kycError);

  if (!(await phoneIsProven(registrationOtpId(input.phone ?? ""), registrationOtpId(input.phone ?? ""), input.otp, input.phoneProof))) {
    throw new AgentServiceError("otpInvalid");
  }

  const shopCoords = chosenPoint(input.placePoint) ?? (await geocodeWithFallback([input.shopAddress, input.city]));

  let referringAgentId: string | null = null;
  const referredByAgentCode = input.referredByAgentCode?.trim();
  if (referredByAgentCode) {
    const referrer = await prisma.agentProfile.findUnique({
      where: { agentCode: referredByAgentCode },
    });
    if (!referrer) throw new AgentServiceError("referrerNotFound");
    referringAgentId = referrer.id;
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      phone: input.phone?.trim() || null,
      identity: {
        create: {
          secondaryPhone: input.alternatePhone?.trim() || null,
          whatsappNumber: input.whatsappNumber?.trim() || input.phone?.trim() || null,
          // Age is always derived from the date of birth, never typed in.
          age: input.dateOfBirth ? ageFromDob(input.dateOfBirth) : input.age ?? null,
          dateOfBirth: input.dateOfBirth ?? null,
          panNumber: upper(input.panNumber) || null,
          panCardUrl: input.panCardUrl?.trim() || null,
          aadhaarNumber: input.aadhaarNumber?.trim() || null,
          aadhaarFrontUrl: input.aadhaarFrontUrl?.trim() || null,
          aadhaarBackUrl: input.aadhaarBackUrl?.trim() || null,
          website: input.website?.trim() || null,
          bankAccountName: input.bankAccountName?.trim() || null,
          bankAccountNumber: input.bankAccountNumber?.trim() || null,
          bankIfsc: upper(input.bankIfsc) || null,
          bankName: input.bankName?.trim() || null,
          bankBranch: input.bankBranch?.trim() || null,
          cancelledChequeUrl: input.cancelledChequeUrl?.trim() || null,
        },
      },
      slug: await uniqueAgentUserSlug(input.shopName || name),
      passwordHash: await hashPassword(input.password),
      role: "AGENT",
      agentProfile: {
        create: {
          city: input.city.trim(),
          shopName: input.shopName.trim(),
          shopAddress: input.shopAddress.trim(),
          shopLatitude: shopCoords?.latitude ?? null,
          shopLongitude: shopCoords?.longitude ?? null,
          alternatePhone: input.alternatePhone?.trim() || null,
          yearsExperience: input.yearsExperience ?? null,
          staffCount: input.staffCount ?? null,
          reraNumber: upper(input.reraNumber) || null,
          gstNumber: upper(input.gstNumber) || null,
          referringAgentId,
          documents: input.documents?.length
            ? { create: input.documents.map((doc) => ({ type: doc.type, url: doc.url })) }
            : undefined,
        },
      },
    },
    include: { agentProfile: true },
  });

  await tellAdmins("New channel partner", `${name} from ${input.city.trim()} registered and is waiting to be checked.`, "/admin/agents");
  return user;
}

export async function approveAgent(agentProfileId: string) {
  const [agent, { siteName }] = await Promise.all([
    prisma.agentProfile.update({
      where: { id: agentProfileId },
      data: { status: "APPROVED", rejectionReason: null, verifiedAt: new Date() },
      include: { user: { select: { id: true, phone: true, email: true } } },
    }),
    getSiteSettings(),
  ]);
  await notifyUser(
    agent.user,
    `Your ${siteName} channel partner profile is verified. Pay for your plan to get your Channel Partner Code.`,
    "Channel Partner profile verified"
  );
  return agent;
}

export async function rejectAgent(agentProfileId: string, reason: string) {
  return prisma.agentProfile.update({
    where: { id: agentProfileId },
    data: { status: "REJECTED", rejectionReason: reason.trim() || null },
  });
}

// % of the referred agent's first Prime subscription payment — §3.20, a
// one-time credit (confirmed with the client as the reading of "10%
// commission from the new agent's code"), the direct parallel to
// §3.11's investor-referral credit. Rate is admin-editable
// (SiteSettings.agentReferralPercent), fetched below.
export async function activateAgentPrime(
  agentProfileId: string,
  planId: string,
  razorpayPaymentId: string | null = null
) {
  const [agent, plan, settings] = await Promise.all([
    prisma.agentProfile.findUnique({
      where: { id: agentProfileId },
      include: {
        user: true,
        referringAgent: { include: { user: { select: { id: true, phone: true, email: true } } } },
      },
    }),
    prisma.plan.findUnique({ where: { id: planId } }),
    getSiteSettings(),
  ]);
  if (!agent) throw new AgentServiceError("notFound");
  if (agent.status !== "APPROVED") {
    throw new AgentServiceError("notVerified");
  }
  if (!plan) throw new AgentServiceError("planNotFound");

  // The referral credit is one-time, so it only fires the first time this
  // agent ever activates Prime — i.e. before an Agent Code has been minted.
  // Renewals (agent.agentCode already set) never re-trigger it.
  const isFirstActivation = !agent.agentCode;
  const agentCode = agent.agentCode ?? (await generateAgentCode(agent.city));
  const planTier = "PRIME" as const;
  // Paying early keeps the days that are left.
  const running = await prisma.subscription.findFirst({
    where: { userId: agent.userId, status: "ACTIVE", endDate: { gt: new Date() } },
    orderBy: { endDate: "desc" },
  });
  const from = running?.endDate ?? new Date();
  const splitPercent = settings.agentPlanSplitPercent ?? 50;
  const referralAmount =
    isFirstActivation && agent.referringAgent
      ? Math.round(plan.price * (splitPercent / 100))
      : 0;

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.subscription.updateMany({
      where: { userId: agent.userId, status: "ACTIVE" },
      data: { status: "CANCELLED" },
    }),
    prisma.agentProfile.update({
      where: { id: agentProfileId },
      data: {
        primeStatus: true,
        visibilityDeprioritized: false,
        planTier,
        agentCode,
        renewalAlertSentAt: null,
      },
    }),
    prisma.subscription.create({
      data: {
        userId: agent.userId,
        planId,
        status: "ACTIVE",
        amount: plan.price,
        razorpayPaymentId,
        endDate: plan.durationDays
          ? new Date(from.getTime() + plan.durationDays * 24 * 60 * 60 * 1000)
          : null,
      },
    }),
  ];

  const referralAuto = !!agent.referringAgent && (await canAutoCredit("AGENT_REFERRAL", agent.referringAgent.id));
  if (referralAmount > 0 && agent.referringAgent && referralAuto) {
    ops.push(
      prisma.commissionLedgerEntry.create({
        data: {
          agentId: agent.referringAgent.id,
          type: "AGENT_REFERRAL",
          amount: referralAmount,
          refId: agentProfileId,
          note: `${splitPercent}% referral for channel partner ${agentCode}'s first membership payment`,
        },
      }),
      prisma.agentProfile.update({
        where: { id: agent.referringAgent.id },
        data: { walletBalance: { increment: referralAmount } },
      })
    );
  }

  const [, updatedAgent] = (await prisma.$transaction(ops)) as [unknown, AgentProfile, ...unknown[]];

  // Phase 4 — only Prime agents with known coordinates are dispatch/broadcast
  // candidates; index (or re-index, on renewal) them the moment Prime is live.
  if (agent.shopLatitude != null && agent.shopLongitude != null) {
    await indexAgentLocation(agentProfileId, agent.shopLatitude, agent.shopLongitude);
  }

  await notifyUser(
    agent.user,
    `Your Channel Partner plan is active. Your Channel Partner Code is ${agentCode}.`,
    "Plan active: your Channel Partner Code"
  );

  if (referralAmount > 0 && agent.referringAgent && referralAuto) {
    await notifyUser(
      agent.referringAgent.user,
      `You earned ₹${referralAmount} for referring channel partner ${agentCode}, who just joined. It's now in your wallet.`,
      "Channel Partner referral commission credited"
    );
  }

  return updatedAgent;
}

export async function getAgentByUserId(userId: string) {
  return prisma.agentProfile.findUnique({
    where: { userId },
    include: { user: { include: { identity: true } }, documents: true, investors: true },
  });
}

export async function getAgentCommissionSummary(agentProfileId: string) {
  const entries = await prisma.commissionLedgerEntry.findMany({
    where: { agentId: agentProfileId },
    orderBy: { createdAt: "desc" },
  });

  const totals: Record<string, number> = {
    REGISTRATION_REFERRAL: 0,
    DEAL_PROFIT_SHARE: 0,
    BROKERAGE: 0,
    UNLOCK_SPLIT: 0,
    GOLD_SPLIT: 0,
    BOOKING_SPLIT: 0,
    AGENT_REFERRAL: 0,
    CUSTOMER_PROPERTY_UPDATE: 0,
    REFERRAL_CUSTOMER_RENEWAL: 0,
    COMPANY_FIVE_STAR_REWARD: 0,
  };
  for (const entry of entries) {
    totals[entry.type] = (totals[entry.type] ?? 0) + entry.amount;
  }

  return { entries: await withEarningSource(entries), totals };
}

export async function getAgentByCode(agentCode: string) {
  const code = agentCode.trim().toUpperCase();
  return prisma.agentProfile.findFirst({
    where: {
      agentCode: code,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          identity: {
            select: {
              logoUrl: true,
              website: true,
              metaChannelUrl: true,
              whatsappNumber: true,
              address: true,
            },
          },
        },
      },
      listings: {
        where: {
          approvalStatus: "APPROVED",
          isDelisted: false,
        },
        include: {
          images: {
            orderBy: { order: "asc" },
          },
          masterProperty: true,
        },
        orderBy: { createdAt: "desc" },
      },
      ratings: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });
}
