import Link from "next/link";
import { redirect } from "next/navigation";
import { Home, MapPin, MessageCircle, Phone, Search } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/format";
import { searchPartnerProperties, type PartnerProperty } from "@/lib/partnerUnlock";
import { PropertyCode } from "@/components/PropertyCode";
import { OpenWithCreditButton } from "@/components/agent/OpenWithCreditButton";

const TYPES = [
  ["", "All"],
  ["SALE", "For sale"],
  ["RENT", "For rent"],
] as const;

/** A partner searches other partners' properties for their buyer and opens one with a credit. */
export default async function FindPropertyPage({ searchParams }: { searchParams: Promise<{ q?: string; listingType?: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await prisma.agentProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, status: true, primeStatus: true, brochureCredits: true },
  });
  if (!agent) redirect("/register/agent");

  const { q = "", listingType = "" } = await searchParams;
  const active = agent.status === "APPROVED" && agent.primeStatus;
  const items = active ? await searchPartnerProperties(agent.id, { q, listingType }) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-3xl font-semibold text-ink">Search properties</h1>
          <p className="mt-1 text-sm text-slate-500">
            Other partners&apos; properties. Open the one your buyer likes with 1 credit to see its address, and the name, code and number of its partner.
          </p>
        </div>
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white px-5 py-3 shadow-soft">
          <p className="text-sm text-slate-500">
            <span className="block text-2xl font-bold text-ink">{agent.brochureCredits}</span> credits left
          </p>
          <Link href="/agent/brochures" className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-ink hover:border-brand-600">
            Recharge
          </Link>
        </div>
      </div>

      <form className="flex flex-wrap gap-3">
        <input
          name="q"
          defaultValue={q}
          aria-label="Search"
          placeholder="Property code, area, society or city"
          className="h-12 min-w-0 flex-1 basis-64 rounded-xl border border-slate-200 bg-white px-4 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
        <select name="listingType" defaultValue={listingType} aria-label="For sale or rent" className="h-12 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-ink">
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700">
          <Search className="h-4 w-4" /> Search
        </button>
      </form>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {active ? "No property of another partner matches. Try the area or the city only." : "Search opens with an approved account and an active plan."}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((p) => (
            <Result key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function Result({ p }: { p: PartnerProperty }) {
  const text = encodeURIComponent(`Hello, I am also a channel partner. I have a buyer for your property "${p.title}" (${p.propertyCode}).`);
  const button = "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold text-white";
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft">
      <Link href={`/listings/${p.slug}`} className="flex gap-3">
        <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-50 text-brand-700">
          {p.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.photo} alt="" className="h-full w-full object-cover" />
          ) : (
            <Home className="h-6 w-6" />
          )}
        </span>
        <span className="min-w-0 text-sm">
          {p.booked && <span className="mb-1 inline-block rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">Booked</span>}
          <span className="block font-bold text-ink">{p.title}</span>
          <span className="block text-slate-600">
            {p.kind} · {p.rent ? "For rent" : "For sale"}
          </span>
          <span className="block text-base font-bold text-brand-700">
            {formatINR(p.price)}
            {p.rent && "/month"}
          </span>
          <span className="flex items-center gap-1 text-slate-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> {p.where}
          </span>
        </span>
      </Link>
      <PropertyCode code={p.propertyCode} />
      <div className="mt-auto">
        {p.partner ? (
          <div className="rounded-xl bg-brand-50/60 p-4 text-sm">
            <p className="font-bold text-ink">
              {p.partner.name}
              {p.partner.code && ` (${p.partner.code})`}
            </p>
            {p.partner.shop && <p className="text-slate-600">{p.partner.shop}</p>}
            <p className="font-semibold text-ink">{p.partner.phone ?? "No number on file. Please contact the company."}</p>
            {p.address && <p className="mt-1 text-slate-600">{p.address}</p>}
            {p.partner.phone && (
              <div className="mt-3 flex gap-2">
                <a href={`tel:${p.partner.phone}`} className={`${button} bg-brand-600 hover:bg-brand-700`}>
                  <Phone className="h-4 w-4" /> Call
                </a>
                <a href={`https://wa.me/91${p.partner.phone.replace(/\D/g, "").slice(-10)}?text=${text}`} target="_blank" rel="noopener noreferrer" className={`${button} bg-emerald-600 hover:bg-emerald-700`}>
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </div>
            )}
          </div>
        ) : p.booked ? (
          <p className="rounded-xl bg-red-50 p-3 text-center text-sm font-semibold text-red-700">This property is already booked.</p>
        ) : (
          <OpenWithCreditButton agentListingId={p.id} />
        )}
      </div>
    </article>
  );
}
