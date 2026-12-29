import type { DetailRow } from "@/lib/requirementRows";

/** Label and answer, one pair per line on a phone and two side by side on a wide screen. */
export function DetailRows({ rows }: { rows: DetailRow[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="w-32 shrink-0 text-slate-500">{label}</dt>
          <dd className="min-w-0 break-words font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
