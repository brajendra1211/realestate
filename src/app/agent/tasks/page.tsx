import { redirect } from "next/navigation";
import { Phone } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { rentTasksFor } from "@/lib/rentTask";
import { AutoRefresh } from "@/components/AutoRefresh";
import { acceptRentTaskAction } from "./actions";

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function DailyTaskPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
  if (!agent) redirect("/register/agent");
  const tasks = await rentTasksFor(agent.id);
  const fresh = tasks.filter((t) => !t.accepted);
  const mine = tasks.filter((t) => t.accepted);

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
      <AutoRefresh seconds={30} />
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink">Daily Task</h1>
        <p className="mt-1 text-sm text-slate-500">Customers looking for a property on rent in your area. The first to accept gets their number.</p>
      </div>
      {[
        { title: `New tasks (${fresh.length})`, list: fresh, empty: "No new task right now." },
        { title: "Accepted by you", list: mine, empty: "You have not accepted a task yet." },
      ].map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">{section.title}</h2>
          {section.list.length === 0 && <p className="text-sm text-slate-500">{section.empty}</p>}
          {section.list.map((t) => (
            <article key={t.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
              <p className="text-sm font-bold text-ink">{(t.propertyType ?? "Any property").replace(/_/g, " ")} on rent</p>
              <p className="text-sm text-slate-600">{t.where}</p>
              <p className="text-xs text-slate-400">{dt(t.createdAt)}</p>
              <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                {t.rows.map(([label, value]) => (
                  <div key={label} className="flex gap-2">
                    <dt className="text-slate-500">{label}:</dt>
                    <dd className="font-semibold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              {t.accepted ? (
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-brand-700">
                  <Phone className="h-4 w-4" /> {t.clientName}
                  {t.clientPhone && <a href={`tel:${t.clientPhone}`} className="underline">{t.clientPhone}</a>}
                </p>
              ) : (
                <form action={acceptRentTaskAction} className="mt-3">
                  <input type="hidden" name="id" value={t.id} />
                  <button type="submit" className="cursor-pointer rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">
                    Accept task
                  </button>
                </form>
              )}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
