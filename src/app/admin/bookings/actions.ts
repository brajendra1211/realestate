"use server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { releaseBooking } from "@/lib/booking";

export async function releaseBookingAction(formData: FormData) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) return;
  const status = formData.get("status") === "REFUNDED" ? "REFUNDED" : "CANCELLED";
  await releaseBooking(String(formData.get("id") ?? ""), status, String(formData.get("reason") ?? ""));
  revalidatePath("/admin/bookings");
}
