import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Circle, Clock3, Phone, UserCheck } from "lucide-react";
import { DetailRows } from "@/components/DetailRows";
import { PropertyCode } from "@/components/PropertyCode";
import type { BuyerProperty, JourneyPartner, OwnerProperty } from "@/lib/journey";
import type { Step } from "@/lib/journeySteps";

const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-2.5 text-sm">
      {steps.map((s) => (
        <li key={s.label} className="flex gap-2.5">
          {s.done ? <CheckCircle2 aria-label="Done" className="h-5 w-5 shrink-0 text-emerald-600" /> : s.text ? <Clock3 aria-label="Now" className="h-5 w-5 shrink-0 text-amber-600" /> : <Circle aria-label="Later" className="h-5 w-5 shrink-0 text-slate-300" />}
          <div className="min-w-0">
            <p className={s.done || s.text ? "font-semibold text-ink" : "text-slate-500"}>
              {s.label}
              {s.at && <span className="ml-2 text-xs font-normal text-slate-500">{when(s.at)}</span>}
            </p>
            {s.text && <p className="text-xs text-slate-600">{s.text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Partner({ partner, none }: { partner: JourneyPartner | null; none: string }) {
  return (
    <div className={`rounded-xl p-3 text-sm ${partner ? "bg-emerald-50 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>
      <p className="text-xs font-semibold">Channel partner</p>
      {partner ? (
        <>
          <p className="mt-0.5 flex items-center gap-1.5 font-bold">
            <UserCheck className="h-4 w-4 shrink-0" /> {partner.name}
            {partner.code && ` (${partner.code})`}
          </p>
          {partner.shopName && <p>{partner.shopName}</p>}
          {partner.since && <p className="text-xs">Assigned on {when(partner.since)}</p>}
          {partner.phone && (
            <a href={`tel:${partner.phone}`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 font-bold underline">
              <Phone className="h-4 w-4" /> {partner.phone}
            </a>
          )}
        </>
      ) : (
        <p className="mt-0.5 font-semibold">{none}</p>
      )}
    </div>
  );
}

/** One property of an owner or a buyer: what it is, who is assigned to it, and which step it is on. */
export function JourneyCard({ title, href, image, code, status, details, partner, noPartner, steps, children }: {
  title: string;
  href: string | null;
  image: string | null;
  code: string | null;
  status: string;
  details: OwnerProperty["details"];
  partner: JourneyPartner | null;
  noPartner: string;
  steps: Step[];
  children?: React.ReactNode;
}) {
  return (
    <article className="@container rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex gap-4">
        <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-24 sm:w-32">
          {image ? <Image src={image} alt="" fill sizes="128px" className="object-cover" /> : <span className="flex h-full items-center justify-center text-xs text-slate-500">No photo</span>}
        </div>
        <div className="min-w-0">
          <h3 className="break-words font-bold text-ink">{href ? <Link href={href} className="text-brand-600 hover:underline">{title}</Link> : title}</h3>
          <p className="mt-0.5 text-sm font-semibold text-slate-700">{status}</p>
          <PropertyCode code={code} className="mt-2" />
        </div>
      </div>
      <div className="mt-4 grid gap-5 @xl:grid-cols-2">
        <DetailRows rows={details} single />
        <div className="space-y-4">
          <Partner partner={partner} none={noPartner} />
          <Steps steps={steps} />
        </div>
      </div>
      {children}
    </article>
  );
}

/** `admin`: no owner-only buttons. `tracking`: the page the Track button opens; its link
 * is also the one for paying, which may be passed on, so it leaves the address out. */
export function OwnerPropertyCard({ p, admin = false, tracking = false }: { p: OwnerProperty; admin?: boolean; tracking?: boolean }) {
  const r = p.request;
  const l = r.agentListing;
  const button = "inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-bold";
  return (
    <JourneyCard
      title={p.title}
      href={l?.approvalStatus === "APPROVED" ? `/listings/${l.slug}` : null}
      image={p.image}
      code={l?.masterProperty.masterId ?? null}
      status={p.statusLabel}
      details={tracking ? p.details.filter(([label]) => label !== "Address") : p.details}
      partner={p.partner}
      noPartner={r.status === "ADMIN_DESK" || r.status === "SUBMITTED" ? "Our team is handling this one." : "Not assigned yet."}
      steps={p.steps}
    >
      <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{p.payment.lines.join(" ")}</p>
      {!admin && r.status !== "CANCELLED" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {r.status === "AWAITING_PAYMENT" && (
            <Link href={`/pay/${r.id}?k=${r.statusToken}`} className={`${button} bg-brand-600 text-white hover:bg-brand-700`}>Pay listing fee</Link>
          )}
          {r.status !== "SUBMITTED" && !tracking && (
            <Link href={`/list-property/request/${r.id}?k=${r.statusToken}`} className={`${button} border border-slate-300 text-slate-700 hover:bg-slate-50`}>Track this request</Link>
          )}
        </div>
      )}
    </JourneyCard>
  );
}

export function BuyerPropertyCard({ p }: { p: BuyerProperty }) {
  return (
    <JourneyCard title={p.title} href={p.slug && `/listings/${p.slug}`} image={p.image} code={p.code} status={p.statusLabel} details={p.details} partner={p.partner} noPartner="Not assigned yet." steps={p.steps} />
  );
}
