"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  adminAssignInterest,
  adminBuzzSelectedAgents,
  adminRebuzzInterest,
  closeInterest,
  BuyerInterestError,
  MAX_ACCEPTORS,
} from "@/lib/buyerInterest";

async function requireAdmin() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");
}

/** Several partners at once: buzz them (they accept) or assign the buyer to them directly. */
export async function sendToPartnersAction(
  _previous: { ok: boolean; message: string } | null,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const agentIds = [...new Set(formData.getAll("agentId").map(String).filter(Boolean))];
  if (!id || agentIds.length === 0) return { ok: false, message: "Select at least one partner." };

  try {
    if (formData.get("mode") === "ASSIGN") {
      const taken = await prisma.buyerInterestAcceptance.findMany({ where: { interestId: id }, select: { agentId: true } });
      const fresh = agentIds.filter((a) => !taken.some((t) => t.agentId === a));
      if (taken.length + fresh.length > MAX_ACCEPTORS) {
        return { ok: false, message: `Only ${MAX_ACCEPTORS} partners can be on one buyer. ${Math.max(0, MAX_ACCEPTORS - taken.length)} places left.` };
      }
      for (const agentId of fresh) await adminAssignInterest(id, agentId);
      revalidatePath("/admin/buyer-leads");
      return { ok: true, message: `Assigned to ${fresh.length} partner(s).` };
    }
    const sent = await adminBuzzSelectedAgents(id, agentIds);
    revalidatePath("/admin/buyer-leads");
    const skipped = agentIds.length - sent;
    return { ok: true, message: `Buzzed ${sent} partner(s).${skipped > 0 ? ` ${skipped} skipped (buzzer alerts off).` : ""}` };
  } catch (e) {
    if (e instanceof BuyerInterestError) return { ok: false, message: e.message };
    throw e;
  }
}

export async function rebuzzInterestAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id) await adminRebuzzInterest(id);
  revalidatePath("/admin/buyer-leads");
}

export async function closeInterestAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (id) await closeInterest(id, note || undefined);
  revalidatePath("/admin/buyer-leads");
}
