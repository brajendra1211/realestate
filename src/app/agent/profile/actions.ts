"use server";

import { isValidMobile } from "@/lib/validators";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { chosenPoint } from "@/lib/places";
import { indexAgentLocation } from "@/lib/agentGeo";

export async function updateAgentProfileAction(formData: FormData) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") {
    redirect("/login");
  }

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const secondaryPhone = String(formData.get("secondaryPhone") ?? "").trim();
  const whatsappNumber = String(formData.get("whatsappNumber") ?? "").trim();
  if ([phone, secondaryPhone, whatsappNumber].some((v) => v && !isValidMobile(v))) redirect("/agent/profile?error=invalidPhone");
  const email = String(formData.get("email") ?? "").trim();
  const ageStr = String(formData.get("age") ?? "").trim();
  const dobStr = String(formData.get("dateOfBirth") ?? "").trim();
  const shopName = String(formData.get("shopName") ?? "").trim();
  const shopAddress = String(formData.get("shopAddress") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();
  const metaChannelUrl = String(formData.get("metaChannelUrl") ?? "").trim();

  // KYC
  const panNumber = String(formData.get("panNumber") ?? "").trim().toUpperCase();
  const panCardUrl = String(formData.get("panCardUrl") ?? "").trim();
  const aadhaarNumber = String(formData.get("aadhaarNumber") ?? "").trim();
  const aadhaarFrontUrl = String(formData.get("aadhaarFrontUrl") ?? "").trim();
  const aadhaarBackUrl = String(formData.get("aadhaarBackUrl") ?? "").trim();

  // Banking & Cancelled Cheque
  const bankAccountName = String(formData.get("bankAccountName") ?? "").trim();
  const bankAccountNumber = String(formData.get("bankAccountNumber") ?? "").trim();
  const bankIfsc = String(formData.get("bankIfsc") ?? "").trim().toUpperCase();
  const bankName = String(formData.get("bankName") ?? "").trim();
  const bankBranch = String(formData.get("bankBranch") ?? "").trim();
  const cancelledChequeUrl = String(formData.get("cancelledChequeUrl") ?? "").trim();

  const age = ageStr ? parseInt(ageStr, 10) : null;
  const dateOfBirth = dobStr ? new Date(dobStr) : null;

  // Update User model
  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      name: name || undefined,
      phone: phone || null,
      email: email || null,
    },
  });

  const identityData = {
    secondaryPhone: secondaryPhone || null,
    whatsappNumber: whatsappNumber || null,
    age: isNaN(age ?? NaN) ? null : age,
    dateOfBirth: dateOfBirth && !isNaN(dateOfBirth.getTime()) ? dateOfBirth : null,
    address: shopAddress || null,
    website: website || null,
    metaChannelUrl: metaChannelUrl || null,
    panNumber: panNumber || null,
    panCardUrl: panCardUrl || null,
    aadhaarNumber: aadhaarNumber || null,
    aadhaarFrontUrl: aadhaarFrontUrl || null,
    aadhaarBackUrl: aadhaarBackUrl || null,
    bankAccountName: bankAccountName || null,
    bankAccountNumber: bankAccountNumber || null,
    bankIfsc: bankIfsc || null,
    bankName: bankName || null,
    bankBranch: bankBranch || null,
    cancelledChequeUrl: cancelledChequeUrl || null,
  };
  await prisma.userIdentity.upsert({
    where: { userId: session.user.id },
    update: identityData,
    create: { userId: session.user.id, ...identityData },
  });

  // Update AgentProfile model
  const point = chosenPoint(formData.get("placePoint"));
  const agent = await prisma.agentProfile.update({
    where: { userId: session.user.id },
    data: {
      shopName: shopName || null,
      shopAddress: shopAddress || null,
      city: city || null,
      alternatePhone: secondaryPhone || null,
      ...(point && { shopLatitude: point.latitude, shopLongitude: point.longitude }),
    },
  });
  // Leads go by this index, which holds Prime partners only.
  if (point && agent.primeStatus) await indexAgentLocation(agent.id, point.latitude, point.longitude);

  revalidatePath("/agent/profile");
  revalidatePath("/agent/dashboard");
  redirect("/agent/profile?saved=1");
}
