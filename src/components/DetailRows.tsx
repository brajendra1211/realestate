import type { DetailRow } from "@/lib/requirementRows";

/** Label and answer, one pair per line on a phone and two side by side on a wide screen (`single`: never, for a narrow card). */
export function DetailRows({ rows, single = false }: { rows: DetailRow[]; single?: boolean }) {
  return (
    <dl className={`grid content-start gap-x-6 gap-y-1.5 text-sm ${single ? "" : "sm:grid-cols-2"}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="w-32 shrink-0 text-slate-500">{label}</dt>
          <dd className="min-w-0 break-words font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
