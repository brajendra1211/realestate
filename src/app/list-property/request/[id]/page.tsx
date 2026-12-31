import Link from "next/link";
import { notFound } from "next/navigation";
import { ownerProperty } from "@/lib/journey";
import { AutoRefresh } from "@/components/AutoRefresh";
import { OwnerPropertyCard } from "@/components/JourneyCard";
import { RebuzzButton } from "./RebuzzButton";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ k?: string }>;

export default async function RequestStatusPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { k } = await searchParams;
  const p = await ownerProperty(id);
  if (!p || !k || p.request.statusToken !== k) notFound();
  const request = p.request;
  const cancelled = request.status === "CANCELLED";
  const live = !cancelled && request.status !== "SUBMITTED";

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <AutoRefresh active={live} />
      <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-soft sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Listing request</p>
        <h1 className="font-display mt-1 text-3xl font-semibold text-ink">
          {cancelled ? "Request cancelled" : p.steps.every((s) => s.done) ? "Your property is live" : p.statusLabel}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {request.ownerName} · {[request.locality, request.city].filter(Boolean).join(", ")}
        </p>

        {request.status === "PENDING_PAYMENT" ? (
          <div className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
            Payment is not complete yet.{" "}
            <Link href="/list-property/request" className="underline">
              Start again
            </Link>
          </div>
        ) : cancelled ? (
          <p className="mt-6 rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">
            This request was cancelled. Please contact support if you were charged.
          </p>
        ) : (
          <div className="mt-6">
            <OwnerPropertyCard p={p} tracking />
          </div>
        )}

        {request.status === "DETAILS_PENDING" && (
          <Link
            href={`/list/${request.formToken}`}
            className="mt-6 inline-flex rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700"
          >
            Add my property details
          </Link>
        )}

        {request.status === "SEARCHING" && (
          <RebuzzButton
            requestId={request.id}
            statusToken={request.statusToken}
            lastBuzzAt={request.lastBuzzAt ? request.lastBuzzAt.toISOString() : null}
            buzzCount={request.buzzCount}
          />
        )}
      </div>
    </div>
  );
}
