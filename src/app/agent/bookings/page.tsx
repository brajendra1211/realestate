import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { NOT_UNPAID } from "@/lib/listing";
import { AutoRefresh } from "@/components/AutoRefresh";
import { mapsLink } from "@/lib/booking";
import { BookingCreator } from "./BookingCreator";
import { bookingReason } from "@/lib/statusReason";

const dt = (d: Date | null) => (d ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
const tone: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  CANCELLED: "bg-slate-100 text-slate-600 ring-slate-200",
  REFUNDED: "bg-rose-50 text-rose-700 ring-rose-200",
};

export default async function AgentBookingsPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await prisma.agentProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
  if (!agent) redirect("/login");

  const [listings, rows] = await Promise.all([
    prisma.agentListing.findMany({
      where: { ...NOT_UNPAID, agentId: agent.id, isDelisted: false, isBooked: false },
      select: { id: true, title: true, price: true, listingType: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.propertyBooking.findMany({
      where: { agentId: agent.id },
      orderBy: { createdAt: "desc" },
      include: { agentListing: { select: { title: true, exactAddress: true, masterProperty: { select: { latitude: true, longitude: true } } } } },
    }),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <AutoRefresh seconds={30} />
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink">Property bookings</h1>
        <p className="mt-1 text-sm text-slate-500">When a buyer likes a property, send a booking link or QR. The buyer pays token money (₹50,000 for a sale, 10% of the rent for a rental, at most ₹50,000), the property is tagged Booked and you get a notification.</p>
      </div>
      <BookingCreator listings={listings} />
      <div className="overflow-x-auto rounded-3xl border border-slate-200/80 bg-white shadow-soft">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>{["Status", "Date", "Buyer", "Property", "Token money"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-slate-400">No bookings yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${tone[r.status] ?? tone.PENDING}`}>{r.status}</span><p className="mt-1.5 min-w-48 text-xs text-slate-600">{bookingReason(r)}</p></td>
                <td className="px-4 py-3 whitespace-nowrap">{dt(r.paidAt ?? r.createdAt)}</td>
                <td className="px-4 py-3">
                  <b className="text-ink">{r.buyerName}</b>
                  <br />
                  <a href={`tel:${r.buyerPhone}`} className="text-xs text-brand-600">{r.buyerPhone}</a>
                  {r.buyerAltPhone && <div className="text-xs text-slate-500">Alternate: <a href={`tel:${r.buyerAltPhone}`} className="text-brand-600">{r.buyerAltPhone}</a></div>}
                  {r.buyerCity && <div className="text-xs text-slate-500">City: {r.buyerCity}</div>}
                  {r.buyerEmail && <div className="text-xs text-slate-500">{r.buyerEmail}</div>}
                  {r.visitPreference && <div className="text-xs font-medium text-slate-700">Visit: {r.visitPreference}</div>}
                  {r.buyerLatitude != null && r.buyerLongitude != null && (
                    <a href={mapsLink(r.buyerLatitude, r.buyerLongitude)!} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-600">📍 Buyer location</a>
                  )}
                </td>
                <td className="px-4 py-3">
                  {r.agentListing.title}
                  <div className="text-xs text-slate-500">{r.agentListing.exactAddress}</div>
                  {mapsLink(r.agentListing.masterProperty.latitude, r.agentListing.masterProperty.longitude, r.agentListing.exactAddress) && (
                    <a href={mapsLink(r.agentListing.masterProperty.latitude, r.agentListing.masterProperty.longitude, r.agentListing.exactAddress)!} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-600">📍 Property location</a>
                  )}
                </td>
                <td className="px-4 py-3 font-semibold">
                  ₹{r.amount.toLocaleString("en-IN")}
                  {r.status === "PAID" && r.agentShare > 0 && <div className="text-xs font-medium text-emerald-700">Your share ₹{r.agentShare.toLocaleString("en-IN")}</div>}
                  {r.selfBooked && <div className="text-xs font-normal text-slate-500">Booked by the buyer in the app</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
