import Link from "next/link";
import { redirect } from "next/navigation";
import { Flame, PhoneCall, ShoppingBag } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AdminPage, StatCard, Pill, EmptyState, btnPrimary, inputCls } from "@/components/admin/ui";
import { updateBuyLeadAction, postCompanyRequirementAction, setRequirementFulfilledAction } from "./actions";

type SearchParams = Promise<{ f?: string }>;

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "HIGH", label: "High priority (₹1 Cr+)" },
  { key: "NEW", label: "Not contacted yet" },
  { key: "DONE", label: "Contacted" },
] as const;

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

const LABELS: Record<string, Record<string, string>> = {
  buyingFor: { SELF_USE: "Self use", INVESTMENT: "Investment" },
  timeline: { IMMEDIATE: "Immediately", "1_MONTH": "Within 1 month", "3_MONTHS": "1 to 3 months", "6_MONTHS": "3 to 6 months", EXPLORING: "Just exploring" },
  loan: { YES: "Yes", NO: "No" },
  furnishing: { ANY: "Any", FURNISHED: "Furnished", SEMI_FURNISHED: "Semi-furnished", UNFURNISHED: "Unfurnished" },
  parking: { YES: "Needed", NO: "Not needed" },
  contactTime: { MORNING: "Morning", AFTERNOON: "Afternoon", EVENING: "Evening", ANYTIME: "Anytime" },
};
const FIELD_NAMES: [string, string][] = [
  ["name", "Name"], ["city", "City"], ["locality", "Area / sector"], ["society", "Society / project"], ["size", "Size wanted"],
  ["buyingFor", "Buying for"], ["timeline", "Wants to buy"], ["loan", "Home loan"], ["furnishing", "Furnishing"],
  ["parking", "Parking"], ["contactTime", "Best time to call"], ["notes", "Other needs"],
];
/** The customer's Buy requirement as label / value pairs (empty answers left out). */
function reqDetails(json: unknown): [string, string][] {
  if (!json || typeof json !== "object") return [];
  const d = json as Record<string, string>;
  return FIELD_NAMES.map(([k, label]) => [label, LABELS[k]?.[d[k]] ?? d[k]] as [string, string]).filter(([, v]) => v);
}

export default async function AdminBuyLeadsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");

  const { f } = await searchParams;
  const filter = FILTERS.some((x) => x.key === f) ? f! : "ALL";

  const where = {
    purpose: "BUY" as const,
    ...(filter === "HIGH" ? { highPriority: true } : {}),
    ...(filter === "NEW" ? { contactedAt: null } : {}),
    ...(filter === "DONE" ? { contactedAt: { not: null } } : {}),
  };
  // Paid Rent requirements: partners take them from Daily Task; the desk follows up the ones nobody took.
  const rentTasks = await prisma.dispatchRequest.findMany({
    where: { purpose: "RENT", requirementDetails: { not: Prisma.DbNull } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      buyer: { select: { name: true, phone: true } },
      acceptedAgent: { select: { agentCode: true, user: { select: { name: true, phone: true } } } },
      _count: { select: { notifications: true } },
    },
  });
  const [rows, staff, total, high, pending] = await Promise.all([
    prisma.dispatchRequest.findMany({
      where,
      orderBy: [{ highPriority: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: { buyer: { select: { id: true, name: true, phone: true } }, acceptedAgent: { select: { agentCode: true, user: { select: { name: true, phone: true } } } } },
    }),
    prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUBADMIN"] } },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.dispatchRequest.count({ where: { purpose: "BUY" } }),
    prisma.dispatchRequest.count({ where: { purpose: "BUY", highPriority: true } }),
    prisma.dispatchRequest.count({ where: { purpose: "BUY", contactedAt: null } }),
  ]);
  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name;

  return (
    <AdminPage
      title="Buy leads desk"
      description="Every BUY requirement lands here, never with partners. ₹1 Cr+ leads are flagged High Priority. Call the customer and log the outcome."
    >
      <AutoRefresh seconds={20} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Total BUY leads" value={total} icon={ShoppingBag} />
        <StatCard label="High priority" value={high} hint="Budget ₹1 Cr+" icon={Flame} tone="amber" />
        <StatCard label="Not contacted" value={pending} hint={pending ? "Call these first" : "All contacted"} icon={PhoneCall} tone="green" />
      </div>

      <details className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
        <summary className="cursor-pointer text-sm font-bold text-ink">+ Post a requirement for a client (shows on the partner board)</summary>
        <form action={postCompanyRequirementAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input name="name" required placeholder="Client name *" className={inputCls} />
          <input name="phone" required placeholder="Client phone *" className={inputCls} />
          <input name="city" required placeholder="City *" className={inputCls} />
          <input name="locality" placeholder="Area / sector" className={inputCls} />
          <input name="society" placeholder="Society / project" className={inputCls} />
          <input name="propertyType" placeholder="Property type (e.g. Flat, Plot)" className={inputCls} />
          <input name="budgetLabel" placeholder="Budget (e.g. 80 L – 1.2 Cr)" className={inputCls} />
          <input name="size" placeholder="Size wanted" className={inputCls} />
          <input name="notes" placeholder="Other needs" className={inputCls} />
          <button type="submit" className={btnPrimary}>Post requirement</button>
        </form>
      </details>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={x.key === "ALL" ? "/admin/buy-leads" : `/admin/buy-leads?f=${x.key}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              filter === x.key ? "bg-ink text-white shadow" : "border border-slate-200 bg-white text-slate-600 hover:border-brand-600"
            }`}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {rentTasks.length > 0 && (
        <details className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-soft">
          <summary className="cursor-pointer text-sm font-bold text-ink">
            Rent requirements (paid) · {rentTasks.filter((r) => r.status === "COMPANY").length} waiting for a partner
          </summary>
          <div className="mt-4 space-y-3">
            {rentTasks.map((r) => {
              const d = (r.requirementDetails ?? {}) as { name?: string; phone?: string; rows?: [string, string][]; notes?: string };
              return (
                <div key={r.id} className="rounded-2xl border border-slate-200 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-ink">
                      {d.name || r.buyer.name} · {r.buyer.phone || d.phone || "no number"}
                    </p>
                    {r.acceptedAgent ? (
                      <Pill tone="green">
                        {r.acceptedAgent.user.name ?? r.acceptedAgent.agentCode} · {r.acceptedAgent.user.phone}
                      </Pill>
                    ) : (
                      <Pill tone="red">{r._count.notifications ? `Waiting · ${r._count.notifications} partners told` : "No partner nearby: call the customer"}</Pill>
                    )}
                  </div>
                  <p className="text-slate-600">
                    {(r.propertyType ?? "Any property").replace(/_/g, " ")} · {r.societyName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[...(d.rows ?? []).map(([k, v]) => `${k}: ${v}`), d.notes, `Paid ₹${r.amount}`, dt(r.createdAt)].filter(Boolean).join(" · ")}
                  </p>
                </div>
              );
            })}
          </div>
        </details>
      )}

      {rows.length === 0 ? (
        <EmptyState icon={ShoppingBag} title="No BUY leads" text="When a customer submits a BUY requirement, it shows up here." />
      ) : (
        <div className="space-y-4">
          {rows.map((r) => {
            const det = (r.requirementDetails ?? {}) as Record<string, string>;
            const byCompany = det.source === "COMPANY";
            const clientName = byCompany ? det.name || "Client" : r.buyer.name;
            const clientPhone = byCompany ? det.phone || null : r.buyer.phone || det.phone || null;
            const fulfilled = r.status === "MATCHED";
            return (
            <div key={r.id} className={`rounded-3xl border bg-white p-5 shadow-soft ${r.highPriority ? "border-amber-300" : "border-slate-200/80"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold text-ink">
                    {byCompany ? clientName : (
                      <Link href={`/admin/people/${r.buyer.id}`} className="hover:underline">
                        {clientName}
                      </Link>
                    )}
                    {byCompany && <span className="ml-2 align-middle"><Pill tone="blue">Posted by company</Pill></span>}
                    <span className="ml-2 align-middle">
                      {fulfilled ? <Pill tone="green">Fulfilled{r.acceptedAgent ? ` by ${r.acceptedAgent.user.name ?? r.acceptedAgent.agentCode}` : ""}</Pill> : <Pill tone="slate">Open on partner board</Pill>}
                    </span>
                    {r.highPriority && (
                      <span className="ml-2 align-middle">
                        <Pill tone="amber">High priority</Pill>
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-500">
                    {r.propertyType ? r.propertyType.replace(/_/g, " ") : "Any type"} · {r.societyName ?? "Any location"} · {r.bhk ? `${r.bhk} BHK` : "Any size"} · Budget {r.budgetLabel ?? "—"}
                    {r.requirementDetails ? "" : ` · within ${r.selectedRadiusKm} km`}
                  </p>
                  <p className="text-xs text-slate-400">
                    Submitted {dt(r.createdAt)}
                    {r.latitude !== 0 || r.longitude !== 0 ? ` · ${r.latitude.toFixed(3)}, ${r.longitude.toFixed(3)}` : ""}
                  </p>
                  {reqDetails(r.requirementDetails).length > 0 && (
                    <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                      {reqDetails(r.requirementDetails).map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">{k}</dt>
                          <dd className="font-semibold text-ink">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
                {clientPhone && (
                  <a
                    href={`tel:${clientPhone}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700"
                  >
                    <PhoneCall className="h-4 w-4" /> Call {clientPhone}
                  </a>
                )}
              </div>
              <form action={updateBuyLeadAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                <input type="hidden" name="id" value={r.id} />
                <select name="staffId" defaultValue={r.staffId ?? ""} className={`${inputCls} !w-52`}>
                  <option value="">Assign staff…</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role === "ADMIN" ? "Admin" : "Staff"})
                    </option>
                  ))}
                </select>
                <input name="staffNote" defaultValue={r.staffNote ?? ""} placeholder="Call notes / outcome" className={`${inputCls} !w-72 flex-1`} />
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <input type="checkbox" name="contacted" defaultChecked={!!r.contactedAt} className="h-4 w-4 accent-brand-600" /> Contacted
                </label>
                <button type="submit" className={btnPrimary}>
                  Save
                </button>
                {r.contactedAt && (
                  <span className="text-xs text-slate-400">
                    Called {dt(r.contactedAt)}
                    {staffName(r.staffId) ? ` by ${staffName(r.staffId)}` : ""}
                  </span>
                )}
              </form>
              <form action={setRequirementFulfilledAction} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="fulfilled" value={fulfilled ? "0" : "1"} />
                <button type="submit" className="text-sm font-semibold text-brand-700 hover:underline">
                  {fulfilled ? "Reopen on partner board" : "Mark fulfilled (close for partners)"}
                </button>
              </form>
            </div>
            );
          })}
        </div>
      )}
    </AdminPage>
  );
}
