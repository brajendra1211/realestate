import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { getInvestorsForAgent } from "@/lib/investor";
import { InvestorFeePayButton } from "@/components/InvestorFeePayButton";
import { investorReason } from "@/lib/statusReason";

export default async function AgentInvestorsPage() {
  const session = await auth();
  if (!session) redirect("/login");

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");

  const investors = await getInvestorsForAgent(agent.id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Referral Partners</h1>
        <a
          href="/agent/investors/new"
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Register Referral Partner
        </a>
      </div>

      {investors.length === 0 ? (
        <p className="mt-6 text-sm text-slate-500">You haven&apos;t registered any referral partners yet.</p>
      ) : (
        <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {investors.map((investor) => (
            <div key={investor.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <div>
                <p className="font-semibold text-slate-900">
                  {investor.user?.name ?? "Referral Partner"}{" "}
                  <span className="font-mono text-xs font-normal text-slate-500">
                    ({investor.investorCode ?? "Pending code"})
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  {investor.user?.phone ? `${investor.user.phone} · ` : ""}
                  Registered {investor.registeredAt.toLocaleDateString("en-IN")}
                  {investor.expiresAt &&
                    ` · expires ${investor.expiresAt.toLocaleDateString("en-IN")}`}
                </p>
                <p className="mt-0.5 text-xs text-slate-700">{investorReason(investor)}</p>
              </div>
              <div className="text-right">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    investor.feeStatus === "PAID"
                      ? "bg-green-50 text-green-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {investor.feeStatus === "PAID" ? "Active" : "Fee pending"}
                </span>
                {investor.feeStatus !== "PAID" && (
                  <div className="mt-2 flex justify-end">
                    <InvestorFeePayButton investorProfileId={investor.id} fee={investor.registrationFee} />
                  </div>
                )}
                <p className="mt-1 text-xs text-slate-400">
                  {investor._count.profitDistributions === 0 || !investor.profitDistributions?.[0]
                    ? "No deal cycles yet"
                    : `${investor._count.profitDistributions} deal cycle${investor._count.profitDistributions > 1 ? "s" : ""} · last ${investor.profitDistributions[0].distributedAt.toLocaleDateString("en-IN")}`}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
