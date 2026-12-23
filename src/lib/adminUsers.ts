import { prisma } from "@/lib/prisma";
import { isValidMobile, isPersonName, normalizePhone } from "@/lib/validators";
import { hashPassword } from "@/lib/password";
import { slugify } from "@/lib/slug";
import { getSiteSettings } from "@/lib/site-settings";

export class AdminUserError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function phoneTakenByOther(digits: string, exceptUserId?: string) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM User
    WHERE phone IS NOT NULL
      AND RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 10) = ${digits}
    LIMIT 5`;
  return rows.some((r) => r.id !== exceptUserId);
}

export type EditUserInput = {
  id: string;
  name: string;
  email: string;
  phone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  company: string;
  address: string;
};

/** Admin edits the basic account fields of any user. Throws AdminUserError with a readable message. */
export async function updateUserByAdmin(input: EditUserInput) {
  const name = input.name.trim();
  if (!name || !isPersonName(name)) throw new AdminUserError("Name can only contain letters.");

  const email = input.email.trim().toLowerCase();
  if (email && !EMAIL.test(email)) throw new AdminUserError("Enter a valid email.");

  for (const [label, v] of [
    ["Mobile", input.phone],
    ["Secondary mobile", input.secondaryPhone],
    ["WhatsApp number", input.whatsappNumber],
  ] as const) {
    if (v.trim() && !isValidMobile(v)) throw new AdminUserError(`${label} must be a valid 10-digit number (starting with 6, 7, 8 or 9).`);
  }

  const user = await prisma.user.findUnique({ where: { id: input.id }, select: { id: true, role: true } });
  if (!user) throw new AdminUserError("User not found.");

  if (email) {
    const other = await prisma.user.findUnique({ where: { email } });
    if (other && other.id !== user.id) throw new AdminUserError("Another account already uses this email.");
  }
  const phone = input.phone.trim() ? normalizePhone(input.phone) : null;
  if (phone && (await phoneTakenByOther(phone, user.id))) throw new AdminUserError("Another account already uses this mobile number.");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name,
      email: email || null,
      phone,
    },
  });

  const identityData = {
    secondaryPhone: input.secondaryPhone.trim() ? normalizePhone(input.secondaryPhone) : null,
    whatsappNumber: input.whatsappNumber.trim() ? normalizePhone(input.whatsappNumber) : null,
    company: input.company.trim() || null,
    address: input.address.trim() || null,
  };
  await prisma.userIdentity.upsert({
    where: { userId: user.id },
    update: identityData,
    create: { userId: user.id, ...identityData },
  });
}

export type CreateUserInput = {
  name: string;
  phone: string;
  email: string;
  role: string;
  password: string;
  /** Channel partner: where the shop is. */
  city?: string;
  shopName?: string;
  /** Referral partner: the channel partner they belong to (AgentProfile id). */
  referringAgentId?: string;
};

async function uniqueUserSlug(base: string, fallback: string) {
  const root = slugify(base) || fallback;
  let slug = root;
  let n = 1;
  while (await prisma.user.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${root}-${n}`;
  }
  return slug;
}

/**
 * Admin creates any account without an OTP: Buyer, Owner, Channel partner (agent) or Referral partner (investor).
 * The admin is vouching for the person, so the mobile number is not proven by OTP and KYC documents are not required
 * (they can be added later from the person's page). A channel partner is created already verified; their code and plan
 * are issued from the usual plan screen. A referral partner starts with the registration fee pending.
 */
export async function createUserByAdmin(input: CreateUserInput) {
  const name = input.name.trim();
  if (!name || !isPersonName(name)) throw new AdminUserError("Name can only contain letters.");
  const role = input.role;
  if (role !== "BUYER" && role !== "OWNER" && role !== "AGENT" && role !== "INVESTOR") {
    throw new AdminUserError("Choose Buyer, Owner, Channel partner or Referral partner.");
  }
  if (!isValidMobile(input.phone)) throw new AdminUserError("Enter a valid 10-digit mobile number (starting with 6, 7, 8 or 9).");
  const phone = normalizePhone(input.phone);
  if (await phoneTakenByOther(phone)) throw new AdminUserError("This mobile number is already registered.");

  const email = input.email.trim().toLowerCase();
  if (email) {
    if (!EMAIL.test(email)) throw new AdminUserError("Enter a valid email.");
    if (await prisma.user.findUnique({ where: { email } })) throw new AdminUserError("This email is already registered.");
  }
  // Owners and channel partners log in with a password; buyers and referral partners log in with an OTP on their mobile.
  const needsPassword = role === "OWNER" || role === "AGENT";
  if (needsPassword && !email) throw new AdminUserError(`${role === "AGENT" ? "Channel partners" : "Owners"} need an email.`);
  if (needsPassword && input.password.length < 8) throw new AdminUserError("Password must be at least 8 characters.");
  const passwordHash = input.password ? await hashPassword(input.password) : null;

  if (role === "AGENT") {
    const city = (input.city ?? "").trim();
    const shopName = (input.shopName ?? "").trim() || name;
    if (!city) throw new AdminUserError("Enter the partner's city.");
    return prisma.user.create({
      data: {
        name,
        phone,
        email,
        role: "AGENT",
        verified: true,
        passwordHash,
        identity: { create: { whatsappNumber: phone } },
        slug: await uniqueUserSlug(shopName, "agent"),
        agentProfile: {
          create: { city, shopName, status: "APPROVED", verifiedAt: new Date() },
        },
      },
    });
  }

  if (role === "INVESTOR") {
    const agent = input.referringAgentId
      ? await prisma.agentProfile.findUnique({ where: { id: input.referringAgentId }, select: { id: true } })
      : null;
    if (!agent) throw new AdminUserError("Pick the channel partner this referral partner belongs to.");
    const settings = await getSiteSettings();
    return prisma.user.create({
      data: {
        name,
        phone,
        email: email || null,
        role: "INVESTOR",
        verified: true,
        passwordHash,
        identity: { create: { whatsappNumber: phone } },
        slug: await uniqueUserSlug(name, "investor"),
        investorProfile: { create: { referringAgentId: agent.id, registrationFee: settings.investorRegistrationFee } },
      },
    });
  }

  return prisma.user.create({
    data: {
      name,
      phone,
      email: email || null,
      role,
      verified: true,
      passwordHash,
    },
  });
}

/**
 * Admin deletes a user. Keeps the properties (re-assigned to the acting admin) and the partner
 * listings (detached from their agent). Refuses to delete admins, yourself, or an agent who still
 * has referral partners (those need to be removed or moved first).
 */
export async function deleteUserByAdmin(userId: string, actingAdminId: string) {
  if (userId === actingAdminId) throw new AdminUserError("You cannot delete your own account.");
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, name: true, agentProfile: { select: { id: true } } },
  });
  if (!user) throw new AdminUserError("User not found.");
  if (user.role === "ADMIN") throw new AdminUserError("Admin accounts cannot be deleted here.");

  const agentId = user.agentProfile?.id;
  if (agentId) {
    const investors = await prisma.investorProfile.count({ where: { referringAgentId: agentId } });
    if (investors > 0) {
      throw new AdminUserError(
        `This channel partner has ${investors} referral partner(s). Delete those people first, then delete this partner.`
      );
    }
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.property.updateMany({ where: { ownerId: userId }, data: { ownerId: actingAdminId } });
        await tx.cartItem.deleteMany({ where: { userId } });
        await tx.cartShare.deleteMany({ where: { OR: [{ userId }, ...(agentId ? [{ agentId }] : [])] } });
        await tx.watchRequirement.deleteMany({ where: { buyerId: userId } });
        if (agentId) {
          await tx.agentListing.updateMany({ where: { agentId }, data: { agentId: null } });
          await tx.agentProfile.updateMany({ where: { referringAgentId: agentId }, data: { referringAgentId: null } });
          await tx.officeVisitor.deleteMany({ where: { agentId } });
          await tx.agentOfficeVisit.deleteMany({ where: { agentId } });
        }
        await tx.user.delete({ where: { id: userId } });
      },
      { timeout: 60000 }
    );
  } catch (e) {
    if (e instanceof AdminUserError) throw e;
    throw new AdminUserError("Could not delete: this user still has linked records that block deletion.");
  }
  return user.name;
}
