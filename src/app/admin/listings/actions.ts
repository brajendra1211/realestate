"use server";

import { onOwnerListingApproved } from "@/lib/listingRequest";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeForType, typeDetailsFromFormData } from "@/lib/propertyTypeSpec";
import { approveGoldListing } from "@/lib/goldListing";
import { attachAgentToListing } from "@/lib/buyerInterest";
import { Prisma } from "@/generated/prisma";

// Admin controls over listings that live in AgentListing: partner-app listings, owner-link listings and Gold customer listings.

async function requireAdmin() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");
  return session;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optInt = (f: FormData, k: string) => {
  const v = str(f, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const flag = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

const LISTING_TYPES = ["SALE", "RENT"] as const;
const PROPERTY_TYPES = ["APARTMENT", "PENTHOUSE", "DUPLEX", "VILLA", "INDEPENDENT_HOUSE", "PLOT", "COMMERCIAL", "OFFICE", "SHOP", "WAREHOUSE", "BUILDER_FLOOR", "FARM_HOUSE", "LAND", "COMMERCIAL_PLOT", "CAFE_RESTAURANT", "PG", "BUSINESS_SETUP"] as const;
const APPROVALS = ["PENDING", "APPROVED", "REJECTED"] as const;

function refresh(id?: string) {
  revalidatePath("/admin/listing-requests");
  revalidatePath("/admin/properties");
  if (id) revalidatePath(`/admin/listings/${id}/edit`);
  revalidatePath("/listings");
}

export async function updateAgentListingAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const back = (q: string) => redirect(`/admin/listings/${id}/edit?${q}`);

  const existing = await prisma.agentListing.findUnique({ where: { id }, select: { id: true, approvalStatus: true, isDelisted: true } });
  if (!existing) redirect("/admin/properties");

  const title = str(formData, "title");
  const description = str(formData, "description");
  const exactAddress = str(formData, "exactAddress");
  const price = optInt(formData, "price");
  const listingType = LISTING_TYPES.find((t) => t === str(formData, "listingType"));
  const propertyType = PROPERTY_TYPES.find((t) => t === str(formData, "propertyType"));
  const approvalStatus = APPROVALS.find((t) => t === str(formData, "approvalStatus"));
  const isDelisted = flag(formData, "isDelisted");
  const statusNote = str(formData, "statusNote");
  if (!title || !description || !exactAddress) back("error=" + encodeURIComponent("Title, description and address are required."));
  if (price === null || price <= 0) back("error=" + encodeURIComponent("Enter a valid price."));
  if (!listingType || !propertyType || !approvalStatus) back("error=" + encodeURIComponent("Choose sale/rent, property type and approval status."));
  const stopping = (approvalStatus === "REJECTED" && existing!.approvalStatus !== "REJECTED") || (isDelisted && !existing!.isDelisted);
  if (stopping && !statusNote) back("error=" + encodeURIComponent("Write the reason: the partner and the owner will see it."));

  const std = normalizeForType(propertyType!, {
    listingType,
    bedrooms: optInt(formData, "bedrooms"),
    bathrooms: optInt(formData, "bathrooms"),
    areaSqft: optInt(formData, "areaSqft"),
    carpetAreaSqft: optInt(formData, "carpetAreaSqft"),
    floorNumber: optInt(formData, "floorNumber"),
    totalFloors: optInt(formData, "totalFloors"),
    furnishing: str(formData, "furnishing") || null,
    facingDirection: str(formData, "facingDirection") || null,
    societyName: str(formData, "societyName") || null,
    maintenanceCharges: optInt(formData, "maintenanceCharges"),
    securityDeposit: optInt(formData, "securityDeposit"),
    bachelorFriendly: formData.has("bachelorFriendly") ? flag(formData, "bachelorFriendly") : true,
    pgGender: str(formData, "pgGender") || null,
    pgSharing: str(formData, "pgSharing") || null,
    foodIncluded: flag(formData, "foodIncluded"),
    commercialSubtype: str(formData, "commercialSubtype") || null,
    typeDetails: typeDetailsFromFormData(formData),
  });

  const amenities = formData.getAll("amenities").map(String).filter(Boolean).join(", ");

  await prisma.agentListing.update({
    where: { id },
    data: {
      title,
      description,
      exactAddress,
      price: price!,
      listingType,
      propertyType,
      approvalStatus,
      isDelisted,
      statusNote: approvalStatus === "REJECTED" || isDelisted ? statusNote || null : null,
      amenities: amenities || str(formData, "amenitiesText") || null,
      videoUrl: str(formData, "videoUrl") || null,
      bedrooms: std.bedrooms,
      bathrooms: std.bathrooms,
      areaSqft: std.areaSqft,
      carpetAreaSqft: std.carpetAreaSqft,
      floorNumber: std.floorNumber,
      totalFloors: std.totalFloors,
      furnishing: std.furnishing,
      facingDirection: std.facingDirection,
      societyName: std.societyName,
      maintenanceCharges: std.maintenanceCharges,
      securityDeposit: std.securityDeposit,
      bachelorFriendly: std.bachelorFriendly,
      pgGender: std.pgGender,
      pgSharing: std.pgSharing,
      foodIncluded: std.foodIncluded,
      commercialSubtype: std.commercialSubtype,
      typeDetails: std.typeDetails ?? Prisma.JsonNull,
    },
  });
  if (approvalStatus === "APPROVED" && existing.approvalStatus !== "APPROVED") await onOwnerListingApproved(id);
  refresh(id);
  redirect(`/admin/listings/${id}/edit?saved=1`);
}

export async function deleteAgentListingAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  // Images, unlocks, saves, visits and ring logs go with it (cascade); the owner's listing request just loses its link.
  await prisma.agentListing.deleteMany({ where: { id } });
  refresh();
  redirect("/admin/properties?deleted=1");
}

/** Quick approve / reject / delist-toggle from the list. */
export async function setAgentListingStateAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const action = str(formData, "action");
  if (action === "approve") {
    const row = await prisma.agentListing.findUnique({ where: { id }, select: { source: true, approvalStatus: true } });
    // A Gold listing starts its 90-day clock and notifies the nearby partners when approved.
    if (row?.source === "CUSTOMER_GOLD" && row.approvalStatus !== "APPROVED") await approveGoldListing(id);
    else {
      await prisma.agentListing.updateMany({ where: { id }, data: { approvalStatus: "APPROVED", statusNote: null } });
      if (row && row.approvalStatus !== "APPROVED") await onOwnerListingApproved(id);
    }
  } else if (action === "reject") {
    await prisma.agentListing.updateMany({ where: { id }, data: { approvalStatus: "REJECTED", statusNote: str(formData, "reason") || null } });
  } else if (action === "delist") {
    await prisma.agentListing.updateMany({ where: { id }, data: { isDelisted: true, delistedAt: new Date(), statusNote: str(formData, "reason") || null } });
  } else if (action === "relist") {
    await prisma.agentListing.updateMany({ where: { id }, data: { isDelisted: false, delistedAt: null, statusNote: null } });
  }
  refresh(id);
  redirect(str(formData, "returnTo") || "/admin/properties");
}

/** Admin attaches a partner to a listing by hand (the partner who listed it stays the listing partner). */
export async function attachPartnerAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  const agentId = str(formData, "agentId");
  if (agentId) await attachAgentToListing(id, agentId, "ADMIN");
  refresh(id);
  redirect(`/admin/listings/${id}/edit?saved=1`);
}

export async function detachPartnerAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  await prisma.agentListingAttachedAgent.deleteMany({ where: { agentListingId: id, agentId: str(formData, "agentId") } });
  refresh(id);
  redirect(`/admin/listings/${id}/edit?saved=1`);
}
