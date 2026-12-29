"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isProspectState, updateProspectByAdmin } from "@/lib/prospects";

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
