import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getAgentByUserId } from "@/lib/agent";
import { getSelfListingPlans } from "@/lib/selfListing";
import { SelfListingPayClient } from "./SelfListingPayClient";

export default async function SelfListingPayPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  const { id } = await params;
  const listing = await prisma.agentListing.findUnique({
    where: { id },
    select: { id: true, agentId: true, selfListed: true, title: true, slug: true, listingPlan: true, paymentStatus: true, listingType: true, price: true },
  });
  if (!listing || listing.agentId !== agent.id || !listing.selfListed) notFound();
  if (listing.paymentStatus === "PAID") redirect("/agent/self-listing");

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Pay to go live</h1>
      <p className="mt-1 text-sm text-slate-500">Step 3 of 3: the property is saved. Pay the plan and it goes live right away.</p>
      <SelfListingPayClient
        listingId={listing.id}
        title={listing.title}
        initialPlan={listing.listingPlan === "GOLD" ? "GOLD" : "BASIC"}
        plans={await getSelfListingPlans()}
      />
    </div>
  );
}
