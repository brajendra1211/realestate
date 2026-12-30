import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { claimWatchForAgent, listOpenWatchesForAgent } from "@/lib/watchlist";
import { sharedCartsForAgent, type CartLine } from "@/lib/cart";
import { getOfficeVisitSummary } from "@/lib/officeVisit";
import { fulfilRequirement, requirementBoardFor, takenRequirements, DispatchServiceError } from "@/lib/dispatch";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";

async function haveProperty(formData: FormData) {
  "use server";
  const session = await auth();
  if (!session) redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  await claimWatchForAgent(String(formData.get("watchId") ?? ""), agent.id, null).catch(() => {});
  revalidatePath("/agent/requirements");
}

async function fulfil(formData: FormData) {
  "use server";
  const session = await auth();
  if (!session) redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  if (agent.status !== "APPROVED" || !agent.primeStatus) redirect("/agent/dashboard");
  try {
    await fulfilRequirement(String(formData.get("id") ?? ""), agent.id);
  } catch (e) {
    if (!(e instanceof DispatchServiceError)) throw e;
    redirect("/agent/requirements?error=taken");
  }
  redirect("/agent/requirements?saved=1");
}

const what = (r: { propertyType: string | null; bhk: number | null }) =>
  [r.bhk && `${r.bhk} BHK`, r.propertyType && (PROPERTY_TYPE_LABELS[r.propertyType] ?? r.propertyType)].filter(Boolean).join(" ") || "Property to buy";

export default async function AgentRequirementsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const session = await auth();
  if (!session) redirect("/login");
  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");

  const { saved, error } = await searchParams;
  const active = agent.status === "APPROVED" && agent.primeStatus;

  const [board, taken, reqs, carts, visit] = await Promise.all([
    active ? requirementBoardFor(agent.id) : [],
    takenRequirements(agent.id),
    listOpenWatchesForAgent(),
    sharedCartsForAgent(agent.id),
    getOfficeVisitSummary(agent.id),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Customer requirements</h1>
        <p className="mt-1 text-sm text-slate-500">
          Open requirements with no match yet. If you have a matching property, tap &quot;I have a property&quot; and the customer gets your details.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm shadow-soft">
        <span className="font-semibold text-ink">Last office visit: </span>
        {visit.last ? visit.last.visitedAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "No visit recorded yet"}
      </div>

      {saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">The client is yours. The number is below: please call now.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Another partner has just taken this requirement.</p>}

      {taken.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-ink">Clients you took</h2>
          {taken.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">{t.clientName}</p>
                <p className="text-sm text-slate-500">{[what(t), t.where, t.budget].filter(Boolean).join(" · ")}</p>
              </div>
              {t.clientPhone ? (
                <a href={`tel:${t.clientPhone}`} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">
                  Call {t.clientPhone}
                </a>
              ) : (
                <span className="text-sm text-slate-500">No number on file. Please contact the company.</span>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink">Requirement board</h2>
        <p className="text-sm text-slate-500">Clients who want to buy in your area. The first partner to take one gets the client&apos;s number.</p>
        {board.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            {active ? "No open requirements in your area right now." : "The board opens with an approved account and an active plan."}
          </p>
        ) : (
          board.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">{what(r)}</p>
                <p className="text-sm text-slate-500">
                  {[[r.society, r.locality, r.city].filter(Boolean).join(", "), r.budget, r.size, r.distanceKm != null && `${r.distanceKm} km away`].filter(Boolean).join(" · ")}
                </p>
                {r.notes && <p className="text-sm text-slate-600">{r.notes}</p>}
              </div>
              <form action={fulfil}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">
                  I can fulfil this
                </button>
              </form>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink">Waiting for a match</h2>
        {reqs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No open requirements right now.
          </p>
        ) : (
          reqs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">
                  {r.purpose} · {r.bhk ? `${r.bhk} BHK` : "Any size"}
                </p>
                <p className="text-sm text-slate-500">
                  {r.societyName ?? "Any society"} · within {r.radiusKm} km{r.budgetMax ? ` · up to ₹${r.budgetMax.toLocaleString("en-IN")}` : ""}
                </p>
              </div>
              <form action={haveProperty}>
                <input type="hidden" name="watchId" value={r.id} />
                <button type="submit" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white">
                  I have a property
                </button>
              </form>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink">Carts sent to you</h2>
        {carts.length === 0 ? (
          <p className="text-sm text-slate-500">No customer has sent you a cart yet.</p>
        ) : (
          carts.map((c) => {
            const items = JSON.parse(c.itemsJson) as CartLine[];
            return (
              <details key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
                <summary className="cursor-pointer font-semibold text-ink">
                  {items.length} properties · {c.createdAt.toLocaleDateString("en-IN")}
                </summary>
                {c.note && <p className="mt-2 text-sm text-slate-600">{c.note}</p>}
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {items.map((it) => (
                    <li key={it.id} className="py-2">
                      {it.title} · {it.city ?? ""} · ₹{it.price.toLocaleString("en-IN")}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })
        )}
      </section>
    </div>
  );
}
