import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { NewListingSearchForm } from "@/app/agent/listings/new/NewListingSearchForm";

export default async function NewSelfListingPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED") redirect("/agent/self-listing");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Self Property: Sell or Rent Out</h1>
      <p className="mt-1 text-sm text-slate-500">Step 1 of 3: where is the property?</p>
      <NewListingSearchForm self />
    </div>
  );
}
