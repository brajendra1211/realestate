/** A buzz nobody accepted keeps the buyer from ringing on another property for this long. */
export const UNANSWERED_HOLD_MS = 24 * 60 * 60 * 1000;

type Buzz<P> = { title: string; booked: boolean; startedAt: Date; acceptances: { at: Date; active: boolean; partner: P }[] };

/**
 * One buyer, one partner. From the buyer's open buzzes: the partner who took them last (so the admin changes a buyer's
 * partner by assigning another one), or a buzz that still waits for one. Null when the buyer may ring on a new property:
 * nothing is open, that property is booked, nobody accepted for a day, or that partner is not active any more.
 */
export function buyerPartner<P>(buzzes: Buzz<P>[], now: number): { partner: (P & { since: Date }) | null; waitingFor: string } | null {
  const open = buzzes.filter((b) => !b.booked);
  const [last] = open
    .flatMap((b) => b.acceptances.map((a) => ({ ...a, title: b.title })))
    .filter((a) => a.active)
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  if (last) return { partner: { ...last.partner, since: last.at }, waitingFor: last.title };
  const waiting = open.find((b) => b.acceptances.length === 0 && b.startedAt.getTime() > now - UNANSWERED_HOLD_MS);
  return waiting ? { partner: null, waitingFor: waiting.title } : null;
}
