"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { addProspect, isProspectState, ProspectError, updateProspectByAdmin } from "@/lib/prospects";

export async function updateProspectAction(formData: FormData) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");
  const state = formData.get("state");
  if (!isProspectState(state)) return;
  // The person may have joined while this page was open: a status that was not touched is not written back.
  const changed = state !== formData.get("was");
  await updateProspectByAdmin(String(formData.get("id") ?? ""), changed ? state : null, String(formData.get("note") ?? ""));
  revalidatePath("/admin/prospects");
}

/** Gives a person who called the office to a partner near them. */
export async function givePartnerAction(input: { agentId: string; name: string; phone: string; place: string }): Promise<{ error?: string }> {
  const session = await auth();
  if (session?.user.role !== "ADMIN") return { error: "Please log in again." };
  const place = String(input.place ?? "").trim().slice(0, 190);
  if (!place) return { error: "Search the location first." };
  try {
    await addProspect(String(input.agentId), { kind: "CP_JOINING", name: input.name, phone: input.phone }, place);
    return {};
  } catch (e) {
    return { error: e instanceof ProspectError ? e.message : "Could not save. Please try again." };
  }
}
