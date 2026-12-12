"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isProspectKind, validSendTime } from "@/lib/prospects";

async function requireAdmin() {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) throw new Error("Unauthorized");
}

function stepData(formData: FormData) {
  const dayOffset = Math.round(Number(formData.get("dayOffset")));
  const sendTime = String(formData.get("sendTime") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const templateName = String(formData.get("templateName") ?? "").trim() || null;
  if (!Number.isFinite(dayOffset) || dayOffset < 0 || dayOffset > 365) throw new Error("Day must be between 0 and 365.");
  if (!validSendTime(sendTime)) throw new Error("Time must look like 10:00.");
  if (message.length < 5) throw new Error("Write the message.");
  return { dayOffset, sendTime, message: message.slice(0, 1000), templateName, active: formData.get("active") === "on" };
}

export async function saveScheduleStepAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const data = stepData(formData);
  if (id) {
    await prisma.prospectScheduleStep.update({ where: { id }, data });
  } else {
    const kind = formData.get("kind");
    if (!isProspectKind(kind)) throw new Error("Bad column.");
    await prisma.prospectScheduleStep.create({ data: { ...data, kind, active: true } });
  }
  revalidatePath("/admin/prospects");
}

export async function deleteScheduleStepAction(formData: FormData) {
  await requireAdmin();
  await prisma.prospectScheduleStep.delete({ where: { id: String(formData.get("id")) } });
  revalidatePath("/admin/prospects");
}
