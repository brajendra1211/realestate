"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { addProspect, markProspectJoined, ProspectError } from "@/lib/prospects";

async function agentId() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") throw new ProspectError("Please log in again.");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) throw new ProspectError("Partner profile not found.");
  return agent.id;
}

export type ProspectActionState = { error?: string; ok?: number };

export async function addProspectAction(_prev: ProspectActionState, formData: FormData): Promise<ProspectActionState> {
  try {
    await addProspect(await agentId(), { kind: formData.get("kind"), name: formData.get("name"), phone: formData.get("phone") });
  } catch (e) {
    return { error: e instanceof ProspectError ? e.message : "Could not save. Please try again." };
  }
  revalidatePath("/agent/prospects");
  revalidatePath("/agent/dashboard");
  return { ok: Date.now() };
}

export async function markProspectJoinedAction(prospectId: string): Promise<{ error?: string }> {
  try {
    await markProspectJoined(await agentId(), prospectId);
  } catch (e) {
    return { error: e instanceof ProspectError ? e.message : "Could not update." };
  }
  revalidatePath("/agent/prospects");
  revalidatePath("/agent/dashboard");
  return {};
}
