"use client";

import { useEffect, useState } from "react";
import { BROADCAST_RADII, radiusLabel } from "@/lib/b2b";

const selectClass =
  "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400";

// The areas we know inside the chosen radius are offered while typing; any other name can be typed too.
export function BroadcastSocietyField() {
  const [radiusKm, setRadiusKm] = useState(BROADCAST_RADII[0]);
  const [societies, setSocieties] = useState<string[]>([]);

  useEffect(() => {
    let current = true;
    fetch(`/api/agent/broadcast/societies?radiusKm=${radiusKm}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: string[]) => current && setSocieties(data))
      .catch(() => {}); // only suggestions
    return () => {
      current = false;
    };
  }, [radiusKm]);

  return (
    <>
      <div>
        <label className="text-sm font-medium text-slate-700">Radius</label>
        <select
          name="radiusKm"
          value={radiusKm}
          onChange={(event) => setRadiusKm(Number(event.target.value))}
          className={selectClass}
        >
          {BROADCAST_RADII.map((km) => (
            <option key={km} value={km}>
              {radiusLabel(km)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="society" className="text-sm font-medium text-slate-700">Society or sector (optional)</label>
        <input id="society" name="society" list="society-names" maxLength={120} autoComplete="off" placeholder="Any society" className={selectClass} />
        <datalist id="society-names">
          {societies.map((society) => (
            <option key={society} value={society} />
          ))}
        </datalist>
      </div>
    </>
  );
}
