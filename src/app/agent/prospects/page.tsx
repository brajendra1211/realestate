import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { prospectRowsFor } from "@/lib/prospectRows";
import { ProspectBoard } from "@/components/agent/ProspectBoard";

export default async function ProspectsPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">My Leads &amp; Invites</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-500">
        Add a name and mobile number. The company sends them messages on a fixed schedule. Messages stop on their own when the person joins or posts
        their property with the same number. If they used another number, press Mark Joined / Stop Shoot.
      </p>
      <div className="mt-6">
        <ProspectBoard rows={await prospectRowsFor(agent.id)} />
      </div>
    </div>
  );
}
