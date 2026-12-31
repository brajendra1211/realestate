/** One step of a property's way: what happens, when it happened, and (for the step it is on) what comes next. */
export type Step = { label: string; done: boolean; at: Date | null; text?: string };

type OwnerFacts = {
  status: string;
  purpose: string;
  createdAt: Date;
  acceptedAt: Date | null;
  verifiedAt: Date | null;
  paidAt: Date | null;
  hasPartner: boolean;
  /** The listing made from the request, once the fee is paid. */
  listing: { approvalStatus: string; createdAt: Date } | null;
};

const HAS_PARTNER = ["ACCEPTED", "LINK_SENT", "AWAITING_PAYMENT", "SUBMITTED"];

/** An owner's property, from the first request to live. `now` is the line shown under the step it is waiting on. */
export function ownerSteps(r: OwnerFacts, now: string): Step[] {
  if (r.status === "CANCELLED") return [];
  const submitted = r.status === "SUBMITTED";
  const live = submitted && (!r.listing || r.listing.approvalStatus === "APPROVED");
  const sent: Step = { label: "Request sent", done: true, at: r.createdAt };
  const paid: Step = { label: "Listing fee paid", done: submitted || (!!r.paidAt && r.status !== "PENDING_PAYMENT"), at: r.paidAt };
  const partner: Step[] = [
    // Our team can list a property without a partner.
    ...(submitted && !r.hasPartner ? [] : [{ label: "Channel partner assigned", done: HAS_PARTNER.includes(r.status), at: r.acceptedAt }]),
    { label: "Property visited and verified", done: submitted || r.status === "AWAITING_PAYMENT", at: r.verifiedAt },
  ];
  // Old requests were paid before a partner was looked for; the old sell desk had no partner at all.
  const paidFirst = !!r.paidAt && !submitted && r.status !== "AWAITING_PAYMENT";
  const steps = [
    sent,
    ...(r.status === "ADMIN_DESK" ? [paid] : paidFirst ? [paid, ...partner] : [...partner, paid]),
    // A rental goes live with the payment; when the team listed a sale is not saved.
    { label: r.purpose === "SELL" ? "Checked by our team and live" : "Live", done: live, at: live && r.purpose !== "SELL" ? (r.listing?.createdAt ?? null) : null },
  ];
  const next = steps.find((s) => !s.done);
  if (next) next.text = now;
  return steps;
}

type BuyerFacts = {
  askedAt: Date;
  /** The partner who helps this buyer with it, and since when. */
  partner: { name: string; since: Date | null } | null;
  visit: { at: Date; done: boolean } | null;
  bookedAt: Date | null;
  /** Nothing more can happen: booked by somebody else, or taken off. */
  gone: boolean;
  /** Set while the buzzer is still looking for a partner. */
  ringing: boolean;
  fmt: (d: Date) => string;
};

/** A buyer's way to one property: asked, partner, visit, booked. */
export function buyerSteps(f: BuyerFacts): Step[] {
  const booked = !!f.bookedAt;
  const steps: Step[] = [
    { label: "Asked about it", done: true, at: f.askedAt },
    { label: "Channel partner assigned", done: !!f.partner, at: f.partner?.since ?? null, text: f.ringing ? "We are ringing partners near this property." : "No partner yet. Open the property and press Buzzer." },
    { label: "Visit fixed", done: !!f.visit, at: f.visit?.at ?? null, text: `Call ${f.partner?.name ?? "your partner"} and choose a time to see it.` },
    { label: "Property visited", done: !!f.visit?.done, at: f.visit?.done ? f.visit.at : null, text: f.visit ? `Your visit is on ${f.fmt(f.visit.at)}.` : undefined },
    { label: "Booked", done: booked, at: f.bookedAt, text: "If you like it, pay the booking amount from the property page." },
  ];
  // A booking without a recorded visit is still finished; a property that is gone has no next step.
  const next = booked || f.gone ? -1 : steps.findIndex((s) => !s.done);
  return steps.filter((s) => !booked || s.done).map((s, i) => (i === next ? s : { label: s.label, done: s.done, at: s.at }));
}
