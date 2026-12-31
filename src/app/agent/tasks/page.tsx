import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { rentTasksFor } from "@/lib/rentTask";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ClientNeedCard, takeButton } from "@/components/agent/ClientNeedCard";
import { acceptRentTaskAction } from "./actions";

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
        <p className="mt-1 text-sm text-slate-500">Customers looking for a property on rent in your area. The first partner to take a client gets the name and number.</p>
      </div>
      {[
        { title: `New clients (${fresh.length})`, list: fresh, empty: "No new client right now." },
        { title: `Clients you took (${mine.length})`, list: mine, empty: "You have not taken a client yet." },
      ].map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">{section.title}</h2>
          {section.list.length === 0 && <p className="text-sm text-slate-500">{section.empty}</p>}
          {section.list.map((t) => (
            <ClientNeedCard
              key={t.id}
              need={t}
              note={{ label: "Posted", at: t.createdAt }}
              client={t.accepted ? { name: t.clientName, phone: t.clientPhone } : undefined}
              action={
                !t.accepted && (
                  <form action={acceptRentTaskAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <button type="submit" className={takeButton}>
                      Take this client
                    </button>
                  </form>
                )
              }
            />
          ))}
        </section>
      ))}
    </div>
  );
}
