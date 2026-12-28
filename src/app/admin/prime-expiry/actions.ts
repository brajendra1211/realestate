"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { activateAgentPrime } from "@/lib/agent";
import { ensureAgentPlan } from "@/lib/agentPlans";

async function requireAdmin() {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) {
    redirect("/login");
  }
  return session;
}

/**
 * Admin action to directly activate or renew 30-day Prime status for a Channel Partner.
 */
export async function adminRenewAgentPrimeAction(formData: FormData) {
  await requireAdmin();

  const agentId = String(formData.get("agentId") ?? "").trim();
  if (!agentId) redirect("/admin/prime-expiry?error=missing_agent");

  try {
    await activateAgentPrime(agentId, (await ensureAgentPlan()).id);
  } catch (error) {
    redirect(`/admin/prime-expiry?error=${error instanceof Error ? error.message : "failed"}`);
  }

  revalidatePath("/admin/prime-expiry");
  revalidatePath("/admin/billing");
  revalidatePath("/admin/partners");
  revalidatePath("/agent/dashboard");
  redirect("/admin/prime-expiry?saved=renewed");
}
