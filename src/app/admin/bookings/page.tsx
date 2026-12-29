import { redirect } from "next/navigation";
import Link from "next/link";
import { CalendarCheck, IndianRupee, Clock } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AdminPage, StatCard, Pill, EmptyState } from "@/components/admin/ui";
import { releaseBookingAction } from "./actions";
import { ReasonForm } from "../properties/ConfirmForm";

const dt = (d: Date | null) => (d ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

export default async function AdminBookingsPage() {
  const session = await auth();
  if (!session || (session.user.role !== "ADMIN" && session.user.role !== "SUBADMIN")) redirect("/login");

  const rows = await prisma.propertyBooking.findMany({
    orderBy: { createdAt: "desc" },
    take: 300,
    include: {
      agentListing: { select: { id: true, title: true, slug: true } },
      agent: { select: { agentCode: true, user: { select: { name: true } } } },
    },
  });
  const paid = rows.filter((r) => r.status === "PAID");
  const total = paid.reduce((n, r) => n + r.amount, 0);

  return (
    <AdminPage title="Property bookings" description="Token money paid by buyers to book a property: who paid, through which partner, for which property and when.">
      <AutoRefresh seconds={30} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Paid bookings" value={paid.length} icon={CalendarCheck} tone="green" />
        <StatCard label="Token money collected" value={`₹${total.toLocaleString("en-IN")}`} icon={IndianRupee} />
        <StatCard label="Awaiting payment" value={rows.filter((r) => r.status === "PENDING").length} icon={Clock} tone="amber" />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={CalendarCheck} title="No bookings yet" text="When a partner sends a booking link and the buyer pays, it shows up here." />
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200/80 bg-white shadow-soft">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {["Date & time", "Buyer", "Mobile", "Partner", "Property", "Property ID", "Amount", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 whitespace-nowrap">{dt(r.paidAt ?? r.createdAt)}</td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {r.buyerName}
                    {r.buyerEmail && <div className="text-xs font-normal text-slate-500">{r.buyerEmail}</div>}
                  </td>
                  <td className="px-4 py-3">
                    {r.buyerPhone}
                    {r.buyerAltPhone && <div className="text-xs text-slate-500">Alt: {r.buyerAltPhone}</div>}
                  </td>
                  <td className="px-4 py-3">{r.agent.user.name} <span className="text-slate-400">({r.agent.agentCode ?? "—"})</span></td>
                  <td className="px-4 py-3"><Link href={`/listings/${r.agentListing.slug}`} className="hover:underline">{r.agentListing.title}</Link></td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.agentListing.id}</td>
                  <td className="px-4 py-3 font-semibold">₹{r.amount.toLocaleString("en-IN")} <span className="text-xs text-slate-400">{r.percent > 0 ? `(${r.percent}%)` : "(fixed)"}</span></td>
                  <td className="px-4 py-3">
                    <Pill tone={r.status === "PAID" ? "green" : r.status === "PENDING" ? "amber" : "red"}>{r.status}</Pill>
                  </td>
                  <td className="px-4 py-3">
                    {(r.status === "PAID" || r.status === "PENDING") && (
                      <ReasonForm action={releaseBookingAction} message="Why? The partner will see this." className="flex gap-2">
                        <input type="hidden" name="id" value={r.id} />
                        <button name="status" value="CANCELLED" className="text-xs font-semibold text-slate-500 hover:underline">Cancel</button>
                        {r.status === "PAID" && <button name="status" value="REFUNDED" className="text-xs font-semibold text-rose-600 hover:underline">Mark refunded</button>}
                      </ReasonForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPage>
  );
}
