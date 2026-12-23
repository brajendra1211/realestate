"use server";

import { isValidMobile } from "@/lib/validators";
import { AuthError } from "next-auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { slugify } from "@/lib/slug";
import { signIn } from "@/auth";

async function uniqueUserSlug(name: string) {
  const base = slugify(name) || "user";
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

export type RegisterState = { error?: string; redirectTo?: string };

export async function register(_prevState: RegisterState, formData: FormData): Promise<RegisterState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  if (phone && !isValidMobile(phone)) return { error: "invalidPhone" };
  const company = String(formData.get("company") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = "OWNER" as const;

  if (!name || !email || password.length < 8) {
    return { error: "validation" };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { error: "duplicate" };
  }

  await prisma.user.create({
    data: {
      name,
      email,
      phone: phone || null,
      identity: { create: { company: company || null } },
      slug: await uniqueUserSlug(name),
      passwordHash: await hashPassword(password),
      role,
    },
  });

  try {
    const targetUrl = "/list-property/request";
    const redirectTo = await signIn("credentials", {
      email,
      password,
      redirect: false,
      redirectTo: targetUrl,
    });
    return { redirectTo: typeof redirectTo === "string" ? redirectTo : targetUrl };
  } catch (error) {
    if (error instanceof AuthError) {
      return { redirectTo: "/login" };
    }
    throw error;
  }
}
