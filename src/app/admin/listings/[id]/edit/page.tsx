import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { EditAgentListingForm } from "./EditAgentListingForm";

type SP = Promise<{ saved?: string; error?: string }>;

export default async function AdminEditAgentListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");

  const { id } = await params;
  const { saved, error } = await searchParams;
  const l = await prisma.agentListing.findUnique({
    where: { id },
    include: { masterProperty: { select: { masterId: true, city: true, locality: true } }, agent: { select: { agentCode: true, user: { select: { name: true } } } } },
  });
  if (!l) notFound();

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8 lg:p-10 space-y-5 font-sans">
      <div className="flex items-center gap-2 text-xs font-bold">
        <Link href="/admin/properties" className="text-blue-600 hover:underline">
          ← All properties
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-black text-slate-900">Edit listing</h1>
        <p className="mt-1 text-xs text-slate-500">
          {l.masterProperty.masterId} · {l.masterProperty.locality ? `${l.masterProperty.locality}, ` : ""}
          {l.masterProperty.city}
          {l.agent ? ` · Partner: ${l.agent.user.name}${l.agent.agentCode ? ` (${l.agent.agentCode})` : ""}` : l.source === "CUSTOMER_GOLD" ? " · Gold customer listing" : ""}
        </p>
        <Link href={`/listings/${l.slug}`} target="_blank" className="mt-1 inline-block text-xs font-bold text-blue-600 hover:underline">
          Live view →
        </Link>
      </div>
      {saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">Saved.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="max-w-4xl">
        <EditAgentListingForm
          listing={{
            id: l.id,
            title: l.title,
            description: l.description,
            exactAddress: l.exactAddress,
            price: l.price,
            listingType: l.listingType,
            propertyType: l.propertyType,
            approvalStatus: l.approvalStatus,
            isDelisted: l.isDelisted,
            amenities: l.amenities,
            videoUrl: l.videoUrl,
            saved: JSON.parse(JSON.stringify(l)) as Record<string, unknown>,
          }}
        />
      </div>
    </div>
  );
}
