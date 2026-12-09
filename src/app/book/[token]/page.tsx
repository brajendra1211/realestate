import { notFound } from "next/navigation";
import { getBookingByToken } from "@/lib/booking";
import { BookPayClient } from "./BookPayClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Book property", robots: { index: false } };

export default async function BookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await getBookingByToken(token);
  if (!b) notFound();
  const l = b.agentListing;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-soft">
        {l.images[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.images[0].url} alt={l.title} className="h-48 w-full object-cover" />
        )}
        <div className="space-y-3 p-6">
          <h1 className="text-xl font-bold text-ink">{l.title}</h1>
          <p className="text-sm text-slate-500">{[l.masterProperty.locality, l.masterProperty.city].filter(Boolean).join(", ")}</p>
          <p className="text-sm text-slate-600">
            {l.listingType === "RENT" ? "Monthly rent" : "Price"}: <b>₹{b.listingPrice.toLocaleString("en-IN")}</b>
          </p>
          <div className="rounded-2xl bg-brand-50 p-4 text-sm text-slate-700">
            Booking amount{b.percent > 0 ? ` (${b.percent}%)` : ""}: <b className="text-lg text-brand-600">₹{b.amount.toLocaleString("en-IN")}</b>
          </div>
          <BookPayClient token={token} status={b.status} amount={b.amount} propertyBooked={l.isBooked && b.status !== "PAID"} />
        </div>
      </div>
    </main>
  );
}
