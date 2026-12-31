import type { ReactNode } from "react";
import { MapPin, MessageCircle, Phone, UserRound } from "lucide-react";
import { DetailRows } from "@/components/DetailRows";
import { meetingTime } from "@/lib/appointment";
import type { DetailRow } from "@/lib/requirementRows";

/** One client's requirement on a partner's page: what, where and every answer; then the button, or the client's number. */
export function ClientNeedCard({
  need,
  note,
  badge,
  client,
  action,
}: {
  need: { title: string; where: string; rows: DetailRow[] };
  note: { label: string; at: Date | null; distanceKm?: number | null };
  badge?: string | null;
  client?: { name: string | null; phone: string | null };
  action?: ReactNode;
}) {
  const button = "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white sm:flex-none";
  const hello = encodeURIComponent(`Hello ${client?.name ?? ""}, I am your Pronesto channel partner. You are looking for: ${need.title}, ${need.where}. When can we talk?`);
  return (
    <article className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-tight text-ink">{need.title}</h3>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            {[need.where || "Location not given", note.distanceKm != null && `${note.distanceKm} km away`].filter(Boolean).join(" · ")}
          </p>
          {note.at && <p className="mt-1 text-xs text-slate-500">{note.label} {meetingTime(note.at)}</p>}
        </div>
        {badge && <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{badge}</span>}
      </div>
      <DetailRows rows={need.rows} />
      {client && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-50/60 p-4">
          <p className="flex items-center gap-2 text-sm">
            <UserRound className="h-5 w-5 text-brand-700" />
            <span>
              <span className="block font-bold text-ink">{client.name ?? "Client"}</span>
              <span className="block text-slate-600">{client.phone ?? "No number on file. Please contact the company."}</span>
            </span>
          </p>
          {client.phone && (
            <div className="flex w-full gap-2 sm:w-auto">
              <a href={`tel:${client.phone}`} className={`${button} bg-brand-600 hover:bg-brand-700`}>
                <Phone className="h-4 w-4" /> Call
              </a>
              <a href={`https://wa.me/91${client.phone.replace(/\D/g, "").slice(-10)}?text=${hello}`} target="_blank" rel="noopener noreferrer" className={`${button} bg-emerald-600 hover:bg-emerald-700`}>
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            </div>
          )}
        </div>
      )}
      {action}
    </article>
  );
}

export const takeButton = "h-11 w-full cursor-pointer rounded-xl bg-brand-600 px-5 text-sm font-bold text-white hover:bg-brand-700 sm:w-auto";
