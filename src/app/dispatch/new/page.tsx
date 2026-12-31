import Link from "next/link";
import { Phone } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { myRequirements } from "@/lib/dispatch";
import { getSiteSettings } from "@/lib/site-settings";
import { DetailRows } from "@/components/DetailRows";
import { DispatchTrigger } from "@/components/DispatchTrigger";
import { RequirementForm } from "@/components/RequirementForm";

export default async function DispatchNewPage({ searchParams }: { searchParams: Promise<{ purpose?: string }> }) {
  const [{ purpose }, session, { unlockPassAmount }] = await Promise.all([searchParams, auth(), getSiteSettings()]);
  const buyer = session?.user.role === "BUYER" ? await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, name: true, phone: true } }) : null;
  const mine = buyer ? await myRequirements(buyer.id) : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-ink">Post my requirement</h1>
      <p className="mt-2 text-sm text-slate-500">
        Tell us what you want to rent or buy. Partners near the area see it, and the first one who can help gets your number and calls you.
      </p>
      <div className="mt-6">
        {buyer ? (
          <RequirementForm fee={unlockPassAmount} name={buyer.name === "Buyer" ? "" : buyer.name} needsPhone={!buyer.phone} initial={purpose === "BUY" ? "BUY" : "RENT"} />
        ) : (
          <Link
            href={`/buyer/login?next=${encodeURIComponent(purpose === "BUY" ? "/dispatch/new?purpose=BUY" : "/dispatch/new")}`}
            className="flex h-12 items-center justify-center rounded-xl bg-brand-600 px-6 text-sm font-bold text-white hover:bg-brand-700"
          >
            Verify your number to start
          </Link>
        )}
      </div>

      {mine.length > 0 && (
        <section className="mt-10 space-y-3">
          <h2 className="text-lg font-bold text-ink">My requirements</h2>
          {mine.map((r) => (
            <article key={r.id} className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
              <div>
                <h3 className="font-bold text-ink">{r.title}</h3>
                <p className="text-sm text-slate-600">{r.where}</p>
                <p className="text-xs text-slate-500">Posted {r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              {r.fulfilled ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-sm">
                  <p className="font-semibold text-emerald-900">{r.partnerName ? `${r.partnerName} is your partner for this` : "Fulfilled by our team"}</p>
                  {r.partnerPhone && (
                    <a href={`tel:${r.partnerPhone}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700">
                      <Phone className="h-4 w-4" /> Call {r.partnerPhone}
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-sm font-semibold text-amber-700">Waiting for a partner</p>
              )}
              <DetailRows rows={r.rows} />
            </article>
          ))}
        </section>
      )}

      <details className="mt-10 rounded-2xl border border-slate-200/80 bg-white p-5">
        <summary className="cursor-pointer text-sm font-bold text-ink">Want to sell or let out instead?</summary>
        <div className="mt-4">
          <DispatchTrigger fee={unlockPassAmount} />
        </div>
      </details>
    </div>
  );
}
