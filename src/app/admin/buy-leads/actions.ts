"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createBuyRequirement, DispatchServiceError } from "@/lib/dispatch";

async function requireAdmin() {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");
  return session;
}

export async function updateBuyLeadAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const staffId = String(formData.get("staffId") ?? "") || null;
  const staffNote = String(formData.get("staffNote") ?? "").trim() || null;
  const contacted = formData.get("contacted") === "on";
  const existing = await prisma.dispatchRequest.findUnique({ where: { id }, select: { contactedAt: true, purpose: true } });
  if (!existing || existing.purpose !== "BUY") return;
  await prisma.dispatchRequest.update({
    where: { id },
    data: {
      staffId,
      staffNote,
      contactedAt: contacted ? (existing.contactedAt ?? new Date()) : null,
    },
  });
  revalidatePath("/admin/buy-leads");
}

/** The company posts a requirement on a client's behalf. It shows on the partners' requirement board. */
export async function postCompanyRequirementAction(formData: FormData) {
  const session = await requireAdmin();
  const v = (k: string) => String(formData.get(k) ?? "").trim();
  try {
    await createBuyRequirement({
      buyerId: session.user.id,
      source: "COMPANY",
      name: v("name"), phone: v("phone"), city: v("city"), locality: v("locality"), society: v("society"),
      propertyType: v("propertyType"), budgetLabel: v("budgetLabel"), size: v("size"), notes: v("notes"),
    });
  } catch (e) {
    if (!(e instanceof DispatchServiceError)) throw e;
  }
  revalidatePath("/admin/buy-leads");
}

/** Staff closes (or reopens) a requirement by hand, for example when the deal was fixed outside the app. */
export async function setRequirementFulfilledAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const fulfilled = formData.get("fulfilled") === "1";
  const row = await prisma.dispatchRequest.findUnique({ where: { id }, select: { purpose: true, requirementDetails: true } });
  if (!row || row.purpose !== "BUY" || !row.requirementDetails) return;
  await prisma.dispatchRequest.update({
    where: { id },
    data: fulfilled ? { status: "MATCHED", acceptedAt: new Date() } : { status: "COMPANY", acceptedByAgentId: null, acceptedAt: null },
  });
  revalidatePath("/admin/buy-leads");
}
