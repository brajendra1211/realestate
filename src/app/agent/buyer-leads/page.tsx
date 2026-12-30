import Link from "next/link";
import { redirect } from "next/navigation";
import { Home, IndianRupee, LockOpen, MapPin, Phone, Search, Store, UserRound, UserSearch } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { visibleInterestsForAgent, shopLink } from "@/lib/buyerInterest";
import { acceptedBuyersFor, type AcceptedBuyer } from "@/lib/buyerLeads";
import { openedProperties, PARTNER_UNLOCK_FEE } from "@/lib/partnerUnlock";
import { meetingTime } from "@/lib/appointment";
import { formatINR } from "@/lib/format";
import { AutoRefresh } from "@/components/AutoRefresh";
import { DetailRows } from "@/components/DetailRows";
import { PropertyCode } from "@/components/PropertyCode";
import { ShareShopButtons } from "./ShareShopButtons";

/** Every partner's properties; the one the buyer likes is opened from its page. */
const FIND = "/properties";

export default async function BuyerLeadsPage() {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");
  const agent = await prisma.agentProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, agentCode: true, user: { select: { name: true } } },
  });
  if (!agent) redirect("/login");

  const [waiting, mine, opened] = await Promise.all([visibleInterestsForAgent(agent.id), acceptedBuyersFor(agent.id), openedProperties(agent.id)]);
  const myShop = agent.agentCode ? shopLink(agent.agentCode) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <AutoRefresh seconds={10} />
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink">Buyer leads</h1>
        <p className="mt-1 text-sm text-slate-500">
          Buyers who verified their number on a property. You are buzzed first for your own listings, and for buyers within 5 km who want a
          property like yours. The first partner to accept gets the buyer, so accept fast, call them, and send your listings link.
        </p>
      </div>

      {myShop && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
          <p className="flex items-center gap-2 text-sm font-bold text-emerald-900">
            <Store className="h-4 w-4" /> Your listings link
          </p>
          <p className="mt-1 break-all text-xs text-emerald-800">{myShop}</p>
          <p className="mt-2 text-xs text-emerald-800">
            A buyer who has paid can open this link and see the full details of <b>all</b> your listings.
          </p>
          <div className="mt-3">
            <ShareShopButtons link={myShop} agentName={agent.user.name} />
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <LockOpen className="h-5 w-5 text-brand-600" /> Your buyer likes another partner&apos;s property?
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Find that property and open it for ₹{PARTNER_UNLOCK_FEE}. You get its full address, and the name and number of the partner who has it. Pay once per property.
        </p>
        <Link href={FIND} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700">
          <Search className="h-4 w-4" /> Find the property
        </Link>
        {opened.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-bold text-ink">Properties you opened ({opened.length})</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {opened.map((p) => (
                <li key={p.slug} className="py-3">
                  <Link href={`/listings/${p.slug}`} className="flex items-center justify-between gap-3 text-sm hover:text-brand-700">
                    <span className="min-w-0">
                      <span className="block font-bold text-ink">{p.title}</span>
                      <span className="block text-slate-500">{p.where}</span>
                    </span>
                    <span className="shrink-0 font-bold text-brand-700">{formatINR(p.price)}{p.rent && "/month"}</span>
                  </Link>
                  <PropertyCode code={p.propertyCode} className="mt-1" />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
          <UserSearch className="h-4 w-4" /> Waiting for a partner ({waiting.length})
        </h2>
        {waiting.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No buyers waiting. When a buyer verifies their number on a property, you get a buzzer here.
          </p>
        ) : (
          waiting.map((w) => (
            <div key={w.id} className="rounded-2xl border-2 border-emerald-400 bg-white p-4 shadow-soft">
              <p className="font-bold text-ink">
                {w.requesterRole === "OWNER" ? "The owner is ringing" : w.primary ? "A buyer wants your listing" : "A buyer near you wants a property"}: {w.title}
              </p>
              {w.changing && <p className="mt-1 text-sm font-semibold text-amber-700">This buyer is changing their channel partner.</p>}
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                <li className="flex gap-2"><Home className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> <span className="first-letter:uppercase">{w.kind}</span></li>
                <li className="flex gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {[w.where, w.distanceKm != null && `${w.distanceKm} km away`].filter(Boolean).join(" · ")}
                </li>
                <li className="flex gap-2"><IndianRupee className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {formatINR(w.price)}</li>
              </ul>
              <p className="mt-2 text-xs text-slate-500">{w.listedByLabel} · Asked {meetingTime(w.createdAt)}</p>
              <p className="mt-2 text-xs font-semibold text-slate-500">Use the buzzer on screen to accept. The name and number open after you accept.</p>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">My buyers ({mine.length})</h2>
        {mine.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">No accepted buyers yet.</p>
        ) : (
          mine.map((b) => (
            <article key={b.id} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                    <UserRound className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="break-words text-lg font-bold leading-tight text-ink">{b.buyerName}</p>
                    <p className="text-sm text-slate-500">
                      {b.fromOwner ? "Owner" : "Buyer"}
                      {b.buyerPhone && ` · ${b.buyerPhone}`}
                      {b.buyerWhatsapp !== b.buyerPhone && ` · WhatsApp ${b.buyerWhatsapp}`}
                    </p>
                  </div>
                </div>
                {b.buyerPhone && (
                  <a href={`tel:${b.buyerPhone}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700">
                    <Phone className="h-4 w-4" /> Call {b.fromOwner ? "owner" : "buyer"}
                  </a>
                )}
              </div>

              <AskedProperty b={b} />
              <DetailRows rows={b.rows} />

              {b.needs.length > 0 && (
                <div className="rounded-2xl bg-brand-50/60 p-4">
                  <h3 className="mb-2 text-sm font-bold text-ink">What this buyer needs</h3>
                  <DetailRows rows={b.needs} />
                </div>
              )}

              {!b.fromOwner && (
                <Link href={FIND} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-ink hover:border-brand-600">
                  <Search className="h-4 w-4" /> Buyer liked another property
                </Link>
              )}
              {myShop && <ShareShopButtons link={myShop} buyerName={b.buyerName} buyerPhone={b.buyerWhatsapp} agentName={agent.user.name} />}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

/** The property the buyer asked about; opens its page when there is one to open. */
function AskedProperty({ b }: { b: AcceptedBuyer }) {
  const body = (
    <>
      <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-50 text-brand-700">
        {b.propertyPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.propertyPhoto} alt="" className="h-full w-full object-cover" />
        ) : (
          <Home className="h-6 w-6" />
        )}
      </span>
      <span className="min-w-0 text-sm">
        {b.interestId && <span className="block text-xs text-slate-500">{b.fromOwner ? "Their property" : "Asked about"}</span>}
        <span className="block font-bold text-ink">{b.propertyTitle}</span>
        <span className="block text-slate-600">{b.propertyKind}</span>
        {b.propertyPrice != null && <span className="block font-bold text-brand-700">{formatINR(b.propertyPrice)}{b.propertyRent && "/month"}</span>}
        <span className="block text-xs text-slate-500">{[b.propertyWhere, b.listedByLabel].filter(Boolean).join(" · ")}</span>
      </span>
    </>
  );
  const box = "flex items-start gap-3 rounded-2xl border border-slate-200/80 p-3";
  return b.propertySlug ? (
    <Link href={`/listings/${b.propertySlug}`} className={`${box} transition hover:border-brand-600`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
