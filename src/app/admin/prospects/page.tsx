import { redirect } from "next/navigation";
import { Ban, CheckCircle2, Clock, Megaphone, Send } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AdminPage, EmptyState, Pill, StatCard } from "@/components/admin/ui";
import { getProspectSchedule, PROSPECT_KINDS, PROSPECT_KIND_LABEL, type ProspectKind } from "@/lib/prospects";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import { deleteScheduleStepAction, saveScheduleStepAction } from "./actions";

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const input = "rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-brand-600 focus:outline-none";

export default async function AdminProspectsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");
  const { kind: k } = await searchParams;
  const kind: ProspectKind = (PROSPECT_KINDS as readonly string[]).includes(k ?? "") ? (k as ProspectKind) : "CP_JOINING";

  const [steps, prospects, counts, msgCounts] = await Promise.all([
    getProspectSchedule(),
    prisma.partnerProspect.findMany({
      where: { kind },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        agent: { select: { agentCode: true, user: { select: { name: true } } } },
        messages: { select: { status: true } },
      },
    }),
    prisma.partnerProspect.groupBy({ by: ["kind", "status"], _count: true }),
    prisma.prospectMessage.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (kd: string, st?: string) => counts.filter((c) => c.kind === kd && (!st || c.status === st)).reduce((n, c) => n + c._count, 0);
  const msg = (st: string) => msgCounts.find((m) => m.status === st)?._count ?? 0;
  const mySteps = steps.filter((s) => s.kind === kind);

  return (
    <AdminPage
      title="Leads & invites automation"
      description="Partners add a name + mobile under Channel Partner Joining, Property Rent Out or Property Sale. The company then sends WhatsApp messages on the calendar below, until the person joins (matched by mobile number) or the partner presses Mark Joined / Stop Shoot."
    >
      {!isWhatsAppConfigured() && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">WhatsApp is not configured on this server, so scheduled messages are marked Failed instead of sent.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Messages sent" value={msg("SENT")} icon={Send} />
        <StatCard label="Waiting to send" value={msg("PENDING")} icon={Clock} tone="amber" />
        <StatCard label="Auto-stopped (joined)" value={msg("AUTO_STOPPED")} icon={CheckCircle2} tone="green" />
        <StatCard label="Failed" value={msg("FAILED")} icon={Ban} tone="rose" />
      </div>

      <div className="flex flex-wrap gap-2">
        {PROSPECT_KINDS.map((kd) => (
          <a
            key={kd}
            href={`/admin/prospects?kind=${kd}`}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${kd === kind ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
          >
            {PROSPECT_KIND_LABEL[kd]} · {count(kd, "ACTIVE")} active / {count(kd, "JOINED")} joined
          </a>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
        <h2 className="text-lg font-bold text-ink">Message calendar: {PROSPECT_KIND_LABEL[kind]}</h2>
        <p className="mt-1 text-xs text-slate-500">
          Day 0 = the day the partner adds the number (if the time has passed, it goes at once). Times are India time. In the text you can use {"{name}"},{" "}
          {"{partner}"}, {"{partnerPhone}"}, {"{code}"}, {"{site}"} and {"{link}"}. WhatsApp only delivers free text to people who messaged you in the last
          24 hours, so for real campaigns fill in an approved template name: its {"{{1}}"} gets the person&apos;s name and {"{{2}}"} the partner&apos;s name. Changes apply to numbers added from now on.
        </p>
        <div className="mt-4 space-y-3">
          {mySteps.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 p-3">
              <form action={saveScheduleStepAction} className="flex flex-wrap items-start gap-2">
                <input type="hidden" name="id" value={s.id} />
                <label className="text-xs font-semibold text-slate-500">
                  Day
                  <input name="dayOffset" type="number" min={0} max={365} defaultValue={s.dayOffset} className={`${input} ml-1 w-16`} />
                </label>
                <label className="text-xs font-semibold text-slate-500">
                  Time
                  <input name="sendTime" type="time" defaultValue={s.sendTime} className={`${input} ml-1`} />
                </label>
                <label className="text-xs font-semibold text-slate-500">
                  Template
                  <input name="templateName" defaultValue={s.templateName ?? ""} placeholder="optional" className={`${input} ml-1 w-40`} />
                </label>
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <input name="active" type="checkbox" defaultChecked={s.active} /> On
                </label>
                <textarea name="message" defaultValue={s.message} rows={2} className={`${input} w-full`} />
                <button className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white">Save</button>
              </form>
              <form action={deleteScheduleStepAction} className="mt-1">
                <input type="hidden" name="id" value={s.id} />
                <button className="text-xs font-semibold text-rose-600 hover:underline">Delete</button>
              </form>
            </div>
          ))}
          <form action={saveScheduleStepAction} className="flex flex-wrap items-start gap-2 rounded-xl border border-dashed border-brand-300 p-3">
            <input type="hidden" name="kind" value={kind} />
            <label className="text-xs font-semibold text-slate-500">
              Day
              <input name="dayOffset" type="number" min={0} max={365} defaultValue={mySteps.length ? mySteps[mySteps.length - 1].dayOffset + 2 : 0} className={`${input} ml-1 w-16`} />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              Time
              <input name="sendTime" type="time" defaultValue="10:00" className={`${input} ml-1`} />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              Template
              <input name="templateName" placeholder="optional" className={`${input} ml-1 w-40`} />
            </label>
            <textarea name="message" required placeholder="New message, e.g. Namaste {name}, ..." rows={2} className={`${input} w-full`} />
            <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">Add message</button>
          </form>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-ink">Numbers added: {PROSPECT_KIND_LABEL[kind]}</h2>
        {prospects.length === 0 ? (
          <EmptyState icon={Megaphone} title="No numbers yet" text="Numbers partners add in this column appear here." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-soft">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Person</th>
                  <th className="px-4 py-2">Added by</th>
                  <th className="px-4 py-2">Messages</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prospects.map((p) => {
                  const sent = p.messages.filter((m) => m.status === "SENT").length;
                  const failed = p.messages.filter((m) => m.status === "FAILED").length;
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2">
                        <p className="font-semibold text-ink">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.phone}</p>
                      </td>
                      <td className="px-4 py-2 text-slate-600">
                        {p.agent.user.name ?? "Partner"} {p.agent.agentCode && <span className="text-xs text-slate-400">({p.agent.agentCode})</span>}
                      </td>
                      <td className="px-4 py-2 text-slate-600">
                        {sent}/{p.messages.length} sent{failed ? <span className="text-rose-600"> · {failed} failed</span> : null}
                      </td>
                      <td className="px-4 py-2">
                        <Pill tone={p.status === "ACTIVE" ? "amber" : p.status === "JOINED" ? "green" : "slate"}>
                          {p.status === "JOINED" ? (p.stopReason === "AUTO_MATCH" ? "Joined (auto)" : "Joined (marked)") : p.status}
                        </Pill>
                      </td>
                      <td className="px-4 py-2 text-xs text-slate-500">{dt(p.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminPage>
  );
}
