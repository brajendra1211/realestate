import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { prisma } from "@/lib/prisma";
import { canEditListing } from "@/lib/listing";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { PropertyCode } from "@/components/PropertyCode";
import { EditListingForm } from "./EditListingForm";

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");

  const { id } = await params;
  const l = await prisma.agentListing.findFirst({
    where: { id, agentId: agent.id },
    include: { images: { orderBy: { order: "asc" }, select: { url: true } }, masterProperty: { select: { masterId: true, city: true, locality: true } } },
  });
  if (!l) notFound();
  if (!canEditListing(l)) redirect("/agent/listings");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <a href="/agent/listings" className="text-sm font-semibold text-blue-600 hover:underline">
        ← My Listings
      </a>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Edit property</h1>
      <p className="mt-1 text-sm text-slate-500">
        {PROPERTY_TYPE_LABELS[l.propertyType] ?? l.propertyType} · {l.listingType === "RENT" ? "For rent" : "For sale"} ·{" "}
        {[l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", ")}
      </p>
      <PropertyCode code={l.masterProperty.masterId} className="mt-2" />
      <EditListingForm
        listing={{
          id: l.id,
          title: l.title,
          description: l.description,
          exactAddress: l.exactAddress,
          price: l.price,
          listingType: l.listingType,
          propertyType: l.propertyType,
          amenities: l.amenities ?? "",
          videoUrl: l.videoUrl ?? "",
          images: l.images.map((i) => i.url),
          saved: JSON.parse(JSON.stringify(l)) as Record<string, unknown>,
        }}
      />
    </div>
  );
}
