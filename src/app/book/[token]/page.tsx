import { notFound } from "next/navigation";
import { getBookingByToken, mapsLink } from "@/lib/booking";
import { BookPayClient } from "./BookPayClient";
import { BuyerDetailsForm } from "./BuyerDetailsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Book property", robots: { index: false } };

export default async function BookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await getBookingByToken(token);
  if (!b) notFound();
  const l = b.agentListing;
  const maps = mapsLink(l.masterProperty.latitude, l.masterProperty.longitude, l.exactAddress);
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
          {b.status === "PAID" && (
            <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-sm">
              <p className="font-semibold text-ink">Property location</p>
              <p className="text-slate-700">{l.exactAddress}</p>
              {maps && (
                <a href={maps} target="_blank" rel="noopener noreferrer" className="inline-block rounded-xl bg-brand-600 px-4 py-2 font-bold text-white">
                  📍 Get directions
                </a>
              )}
              <p className="pt-1 text-slate-600">
                Your partner: <b>{b.agent.user.name}</b>
                {b.agent.user.phone && (
                  <>
                    {" · "}
                    <a href={`tel:${b.agent.user.phone}`} className="font-semibold text-brand-600">
                      {b.agent.user.phone}
                    </a>
                  </>
                )}
              </p>
            </div>
          )}
          {(b.status === "PENDING" || b.status === "PAID") && (
            <BuyerDetailsForm
              token={token}
              initial={{ city: b.buyerCity ?? "", email: b.buyerEmail ?? "", visit: b.visitPreference ?? "", hasLocation: b.buyerLatitude != null }}
            />
          )}
        </div>
      </div>
    </main>
  );
}
