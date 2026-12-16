import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, BellRing, CheckCircle2, XCircle } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AdminPage, StatCard, Pill, EmptyState, inputCls } from "@/components/admin/ui";
import { BuzzerSummary } from "./BuzzerSummary";

type SearchParams = Promise<{ area?: string; agent?: string; result?: string; interest?: string }>;

const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const TONE = { OK: "green", FAILED: "red", SKIPPED: "amber" } as const;
const EVENT_LABEL: Record<string, string> = {
  RING: "Buzzer pressed",
  STEP: "Ladder step",
  SENT: "Partner rung",
  SKIPPED: "Partner left out",
  ACCEPT: "Partner accepted",
  CLOSED: "Closed",
  ADMIN: "Admin",
};

export default async function BuzzerLogPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");
  const { area, agent, result, interest } = await searchParams;

  const where = {
    ...(area ? { OR: [{ city: { contains: area } }, { locality: { contains: area } }] } : {}),
    ...(agent ? { agentCode: { contains: agent } } : {}),
    ...(result === "OK" || result === "FAILED" || result === "SKIPPED" ? { result } : {}),
    ...(interest ? { interestId: interest } : {}),
  };
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [rows, sent, failed, skipped] = await Promise.all([
    prisma.buzzLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.buzzLog.count({ where: { event: "SENT", result: "OK", createdAt: { gte: since } } }),
    prisma.buzzLog.count({ where: { event: "SENT", result: "FAILED", createdAt: { gte: since } } }),
    prisma.buzzLog.count({ where: { event: "SKIPPED", createdAt: { gte: since } } }),
  ]);

  return (
    <AdminPage
      title="Buzzer log"
      description="Where the buzzer is ringing and who picked it up, then every property buzzer call: who pressed it, which step ran (API, OTP, timer, poll, cron or admin), which partner was rung and when, how far they were, and why somebody was left out. Last 300 lines."
    >
      <AutoRefresh seconds={10} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Partners rung (24 h)" value={sent} icon={CheckCircle2} tone="green" />
        <StatCard label="Rung but failed (24 h)" value={failed} hint={failed ? "Push and WhatsApp both failed" : "None"} icon={XCircle} tone="amber" />
        <StatCard label="Left out (24 h)" value={skipped} hint="Alerts off or not Prime" icon={Activity} />
      </div>

      <form className="flex flex-wrap items-end gap-3">
        <input name="area" defaultValue={area ?? ""} placeholder="Area / city" className={inputCls} />
        <input name="agent" defaultValue={agent ?? ""} placeholder="Partner code" className={inputCls} />
        <select name="result" defaultValue={result ?? ""} className={inputCls}>
          <option value="">Any result</option>
          <option value="OK">Rung</option>
          <option value="FAILED">Failed</option>
          <option value="SKIPPED">Left out</option>
        </select>
        <button className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">Filter</button>
        <Link href="/admin/buzzer-log" className="text-sm font-semibold text-slate-500 hover:underline">Clear</Link>
      </form>

      {/* "Result" belongs to single log lines, not to a whole buzzer, so the summary is hidden while it is set. */}
      {!result && <BuzzerSummary area={area} agent={agent} interest={interest} />}

      <h2 className="font-display text-xl font-semibold text-ink">Property buzzer: full log</h2>

      {rows.length === 0 ? (
        <EmptyState icon={BellRing} title="No buzzer calls yet" text="Press the Buzzer on a property (or verify a number on it) and the calls show up here." />
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200/80 bg-white shadow-soft">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">What</th>
                <th className="px-4 py-3">Via</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Partner</th>
                <th className="px-4 py-3">Km</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-slate-50 align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-500">{when(r.createdAt)}</td>
                  <td className="px-4 py-2 font-semibold">
                    {r.interestId ? <Link href={`/admin/buzzer-log?interest=${r.interestId}`} className="hover:underline">{EVENT_LABEL[r.event] ?? r.event}</Link> : EVENT_LABEL[r.event] ?? r.event}
                  </td>
                  <td className="px-4 py-2 text-slate-500">{r.source ?? "—"}</td>
                  <td className="px-4 py-2">{[r.locality, r.city].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-4 py-2 font-semibold">{r.agentCode ?? "—"}</td>
                  <td className="px-4 py-2">{r.distanceKm ?? "—"}</td>
                  <td className="px-4 py-2">{r.result ? <Pill tone={TONE[r.result as keyof typeof TONE] ?? "slate"}>{r.result === "OK" ? "Rung" : r.result === "FAILED" ? "Failed" : "Left out"}</Pill> : "—"}</td>
                  <td className="max-w-md px-4 py-2 text-slate-600">{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
