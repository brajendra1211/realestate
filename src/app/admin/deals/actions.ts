"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { advanceDealStage, recordDeal, DealServiceError } from "@/lib/deal";
import { distributeInvestorDealProfit, InvestorServiceError } from "@/lib/investor";
import type { DealStatus, PaymentMode } from "@/generated/prisma";

async function requireAdmin() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    redirect("/login");
  }
  return session;
}

export async function recordDealAction(formData: FormData) {
  await requireAdmin();

  const dealValue = Number(formData.get("dealValue"));
  const buyerAgentId = String(formData.get("buyerAgentId") ?? "") || null;
  const sellerAgentId = String(formData.get("sellerAgentId") ?? "") || null;
  const paymentMode = String(formData.get("paymentMode") ?? "BANK_TRANSFER") as PaymentMode;
  const note = String(formData.get("note") ?? "");

  try {
    await recordDeal({ dealValue, buyerAgentId, sellerAgentId, paymentMode, note });
  } catch (error) {
    const code = error instanceof DealServiceError ? error.message : "unknown";
    redirect(`/admin/deals?error=${code}`);
  }

  // This Next.js build's client router doesn't reliably process a Server
  // Action's redirect() (see src/app/login/LoginForm.tsx for the deeper
  // writeup) — revalidatePath + staying on the same route sidesteps it
  // entirely instead of redirecting back to where we already are.
  revalidatePath("/admin/deals");
}

/** Our team confirms the registry (both wallets are paid), closes or cancels a deal between two partners. */
export async function moveB2BDealAction(formData: FormData) {
  await requireAdmin();
  try {
    await advanceDealStage(String(formData.get("id") ?? ""), String(formData.get("to") ?? "") as DealStatus, null);
  } catch (error) {
    if (!(error instanceof DealServiceError)) throw error;
    redirect(`/admin/deals?tab=b2b&error=${error.message}`);
  }
  revalidatePath("/admin/deals");
}

export async function distributeProfitAction(formData: FormData) {
  await requireAdmin();

  const investorProfileId = String(formData.get("investorProfileId") ?? "");
  const totalProfit = Number(formData.get("totalProfit"));
  const paymentMode = String(formData.get("paymentMode") ?? "BANK_TRANSFER") as PaymentMode;
  const note = String(formData.get("note") ?? "");
  const customerTransactionRef = String(formData.get("customerTransactionRef") ?? "");

  try {
    await distributeInvestorDealProfit({
      investorProfileId,
      totalProfit,
      paymentMode,
      note,
      customerTransactionRef,
    });
  } catch (error) {
    const code = error instanceof InvestorServiceError ? error.message : "unknown";
    redirect(`/admin/deals?error=${code}`);
  }

  revalidatePath("/admin/deals");
}

export async function recordRentalDealAction(formData: FormData) {
  await requireAdmin();

  const propertyId = String(formData.get("propertyId") ?? "").trim();
  const agentId = String(formData.get("agentId") ?? "").trim();
  const rentAmount = Number(formData.get("rentAmount"));
  const tenantName = String(formData.get("tenantName") ?? "").trim() || null;
  const tenantPhone = String(formData.get("tenantPhone") ?? "").trim() || null;
  const paymentMode = String(formData.get("paymentMode") ?? "BANK_TRANSFER") as PaymentMode;
  const note = String(formData.get("note") ?? "");

  if (!propertyId || !agentId || !rentAmount) {
    redirect(`/admin/deals?error=validation`);
  }

  try {
    const { recordRentalDeal } = await import("@/lib/deal");
    await recordRentalDeal({
      propertyId,
      agentId,
      rentAmount,
      tenantName,
      tenantPhone,
      paymentMode,
      note,
    });
  } catch (error) {
    const code = error instanceof DealServiceError ? error.message : "unknown";
    redirect(`/admin/deals?error=${code}`);
  }

  revalidatePath("/admin/deals");
  revalidatePath("/admin/partners");
  revalidatePath("/admin/properties");
}
