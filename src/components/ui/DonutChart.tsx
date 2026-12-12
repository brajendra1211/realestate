type Segment = { value: number; color: string; label: string };

/**
 * A ring chart in the EMI calculator's style: each segment's share of the whole, with a caption in the middle and a
 * legend under it. An empty or zero total draws a grey ring.
 */
export function DonutChart({ segments, title, big, note }: { segments: Segment[]; title: string; big: string; note: string }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  let start = 0;
  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="relative mx-auto h-48 w-48">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label={`${title} ${big} ${note}`}>
          <circle cx="90" cy="90" r={R} fill="none" stroke="#e2e8f0" strokeWidth="24" />
          {total > 0 &&
            segments.map((s) => {
              const len = (Math.max(0, s.value) / total) * C;
              const el = (
                <circle
                  key={s.label}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="24"
                  strokeDasharray={`${len} ${C}`}
                  strokeDashoffset={-start}
                  className="transition-all duration-500"
                />
              );
              start += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</span>
          <span className="text-2xl font-black text-ink">{big}</span>
          <span className="max-w-24 text-[11px] leading-tight text-slate-400">{note}</span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs font-semibold text-slate-600">
        {segments.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
