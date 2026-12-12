"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { DispatchServiceError } from "@/lib/dispatch";
import { acceptRentTask } from "@/lib/rentTask";

export async function acceptRentTaskAction(formData: FormData) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
  if (!agent) redirect("/register/agent");
  try {
    await acceptRentTask(String(formData.get("id") ?? ""), agent.id);
  } catch (e) {
    // Taken by someone else meanwhile: the refreshed list no longer shows it.
    if (!(e instanceof DispatchServiceError)) throw e;
  }
  revalidatePath("/agent/tasks");
}
