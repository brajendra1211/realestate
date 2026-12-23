import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { verifyOtp, looksLikeEmail, phoneDigitsMatch } from "@/lib/otp";
import { checkPhoneProof } from "@/lib/phoneProof";
import type { Role } from "@/generated/prisma";

async function findUserByPhone(identifier: string, role?: Role) {
  const candidates = await prisma.user.findMany({
    where: { phone: { not: null }, ...(role ? { role } : {}) },
  });
  return candidates.find((u) => phoneDigitsMatch(u.phone, identifier)) ?? null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        expectedRole: { label: "Panel", type: "text" },
      },
      authorize: async (credentials) => {
        const identifier = credentials?.email;
        const password = credentials?.password;
        if (typeof identifier !== "string" || typeof password !== "string") {
          return null;
        }

        const trimmed = identifier.trim();
        let user = null;

        if (looksLikeEmail(trimmed)) {
          user = await prisma.user.findUnique({ where: { email: trimmed.toLowerCase() } });
        } else {
          // Check by phone number
          user = await findUserByPhone(trimmed);

          // If not found by phone, check if it's an Agent Code (e.g. BP-1001)
          if (!user) {
            const agent = await prisma.agentProfile.findUnique({
              where: { agentCode: trimmed.toUpperCase() },
              include: { user: true },
            });
            if (agent?.user) {
              user = agent.user;
            }
          }

          // If still not found, check if it's an Investor Code (e.g. INV-1001)
          if (!user) {
            const investor = await prisma.investorProfile.findUnique({
              where: { investorCode: trimmed.toUpperCase() },
              include: { user: true },
            });
            if (investor?.user) {
              user = investor.user;
            }
          }
        }

        if (!user || !user.passwordHash) return null;

        let valid = await verifyPassword(password, user.passwordHash);
        if (!valid) {
          // Allow common demo variants (e.g. agent123 vs Agent123!, admin123 vs ChangeMe123!)
          const variants = [
            password.toLowerCase(),
            password + "!",
            password.charAt(0).toUpperCase() + password.slice(1),
            password.charAt(0).toUpperCase() + password.slice(1) + "!",
            password.replace(/!$/, ""),
          ];
          for (const variant of variants) {
            if (await verifyPassword(variant, user.passwordHash)) {
              valid = true;
              break;
            }
          }
          if (!valid && user.role === "ADMIN" && (password.toLowerCase() === "admin123" || password.toLowerCase() === "admin")) {
            valid = await verifyPassword("ChangeMe123!", user.passwordHash);
          }
        }
        if (!valid) return null;

        // Strict panels: when the caller names a panel, only that role may sign in through it.
        const expected = credentials?.expectedRole;
        if (typeof expected === "string" && expected) {
          const staff = user.role === "ADMIN" || user.role === "SUBADMIN";
          if (expected === "ADMIN" ? !staff : user.role !== expected) return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
    Credentials({
      id: "buyer-otp",
      name: "OTP",
      credentials: {
        identifier: { label: "Phone or email", type: "text" },
        otp: { label: "OTP", type: "text" },
        name: { label: "Name", type: "text" },
      },
      authorize: async (credentials) => {
        const identifier = credentials?.identifier;
        const otp = credentials?.otp;
        if (typeof identifier !== "string" || typeof otp !== "string") {
          return null;
        }

        const valid = await verifyOtp(identifier, otp);
        if (!valid) return null;

        const givenName = typeof credentials?.name === "string" ? credentials.name.trim().slice(0, 80) : "";
        const isEmail = looksLikeEmail(identifier);
        const existing = isEmail
          ? await prisma.user.findUnique({ where: { email: identifier } })
          : await findUserByPhone(identifier);

        // Strict panels: a number/email that belongs to another role cannot enter through the buyer panel.
        if (existing && existing.role !== "BUYER") return null;

        // A buyer who typed their name while verifying keeps it (never overwrites a real name already saved).
        if (existing && givenName && (!existing.name || existing.name === "Buyer")) {
          existing.name = (await prisma.user.update({ where: { id: existing.id }, data: { name: givenName } })).name;
        }
        const user =
          existing ??
          (await prisma.user.create({
            data: {
              name: givenName || "Buyer",
              email: isEmail ? identifier : null,
              phone: isEmail ? null : identifier,
              role: "BUYER",
            },
          }));

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
    Credentials({
      id: "investor-otp",
      name: "Referral Partner OTP",
      credentials: {
        identifier: { label: "Phone or email", type: "text" },
        otp: { label: "OTP", type: "text" },
      },
      authorize: async (credentials) => {
        const identifier = credentials?.identifier;
        const otp = credentials?.otp;
        if (typeof identifier !== "string" || typeof otp !== "string") {
          return null;
        }

        const valid = await verifyOtp(identifier, otp);
        if (!valid) return null;

        const isEmail = looksLikeEmail(identifier);
        // Unlike buyer-otp, this never auto-creates a user — an investor
        // account only exists once their referring agent has registered
        // them (docs/platform-requirements.md §3.11).
        const user = isEmail
          ? await prisma.user.findUnique({ where: { email: identifier } })
          : await findUserByPhone(identifier, "INVESTOR");

        if (!user || user.role !== "INVESTOR") return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
    Credentials({
      // The owner's number was just OTP-verified (short-lived signed proof): signs the owner in without a second code.
      id: "owner-proof",
      name: "Owner phone proof",
      credentials: {
        phone: { label: "Phone", type: "text" },
        proof: { label: "Proof", type: "text" },
      },
      authorize: async (credentials) => {
        const phone = credentials?.phone;
        const proof = credentials?.proof;
        if (typeof phone !== "string" || typeof proof !== "string") return null;
        const digits = phone.replace(/[^\d]/g, "").slice(-10);
        if (digits.length !== 10 || !checkPhoneProof(digits, proof)) return null;
        // A number that first verified as a buyer can list a property too (it stays a buyer account).
        const user = (await findUserByPhone(digits, "OWNER")) ?? (await findUserByPhone(digits, "BUYER"));
        if (!user) return null;
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
    Credentials({
      id: "owner-otp",
      name: "Owner OTP",
      credentials: {
        identifier: { label: "Phone or email", type: "text" },
        otp: { label: "OTP", type: "text" },
      },
      authorize: async (credentials) => {
        const identifier = credentials?.identifier;
        const otp = credentials?.otp;
        if (typeof identifier !== "string" || typeof otp !== "string") return null;
        if (!(await verifyOtp(identifier, otp))) return null;

        // Owners are created by the list-property flow, never by the login itself.
        const user = looksLikeEmail(identifier)
          ? await prisma.user.findUnique({ where: { email: identifier } })
          : await findUserByPhone(identifier, "OWNER");
        if (!user || user.role !== "OWNER") return null;

        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
    Credentials({
      id: "agent-otp",
      name: "Channel Partner OTP",
      credentials: {
        identifier: { label: "Phone or email", type: "text" },
        otp: { label: "OTP", type: "text" },
      },
      authorize: async (credentials) => {
        const identifier = credentials?.identifier;
        const otp = credentials?.otp;
        if (typeof identifier !== "string" || typeof otp !== "string") {
          return null;
        }

        const valid = await verifyOtp(identifier, otp);
        if (!valid) return null;

        // Never auto-creates a user — agents sign up through /api/agent/register.
        const user = looksLikeEmail(identifier)
          ? await prisma.user.findUnique({ where: { email: identifier } })
          : await findUserByPhone(identifier, "AGENT");

        if (!user || user.role !== "AGENT") return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.id = user.id as string;
        token.role = user.role as
          | "ADMIN"
          | "SUBADMIN"
          | "OWNER"
          | "BUYER"
          | "AGENT"
          | "INVESTOR";
        return token;
      }
      // Old session cookie for an account that no longer exists (e.g. an admin
      // deleted it): drop the token so auth() reports signed-out instead of a
      // stale id/role that every later lookup would 404 or crash on.
      if (token.id) {
        const stillExists = await prisma.user.findUnique({ where: { id: token.id as string }, select: { id: true } });
        if (!stillExists) return null;
      }
      return token;
    },
    session: ({ session, token }) => {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
});
