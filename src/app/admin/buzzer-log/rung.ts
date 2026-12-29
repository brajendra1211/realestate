type Partner = { status: string; buzzerAlerts: boolean };

/**
 * The saved ID lists also hold partners who were never contacted: unapproved ones (property and owner buzzers)
 * and ones with buzzer alerts off (owner requests).
 * shortcut: judged on the partner's settings today; save only contacted IDs when exact history matters.
 */
export function rungPartners(kind: "Property buzzer" | "Rent Out / Sell" | "Find a partner", ids: string[], partners: Map<string, Partner>) {
  // "Find a partner" keeps one notification row per partner actually rung.
  if (kind === "Find a partner") return ids;
  return ids.filter((id) => {
    const p = partners.get(id);
    return p?.status === "APPROVED" && (kind !== "Rent Out / Sell" || p.buzzerAlerts);
  });
}

export const matchesPartner = (query: string, codes: string[]) => codes.some((c) => c.toLowerCase().includes(query.trim().toLowerCase()));

export const areaKey = (area: string) => area.trim().toLowerCase();

/** Picked up wins over closed, closed over ringing; ringing lasts `ringsForMs` from the last ring. A ring in the future waits for the morning. */
export function buzzerState(picked: boolean, closed: boolean, lastRungAt: Date | null, ringsForMs: number, now: number) {
  if (picked) return "PICKED";
  if (closed) return "CLOSED";
  if (lastRungAt && lastRungAt.getTime() > now) return "HELD";
  return lastRungAt && now - lastRungAt.getTime() < ringsForMs ? "RINGING" : "MISSED";
}
