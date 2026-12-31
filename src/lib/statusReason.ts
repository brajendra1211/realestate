import { PAYMENT_MODE_LABELS } from "@/lib/format";
import type { AgentListing, AgentProfile, Deal, InvestorProfile, ListingRequest, PartnerProspect, PayoutRequest, PropertyBooking, SupportTicket, VisitAppointment } from "@/generated/prisma";

// Why a thing is in the state it is in, and what to do next, in one plain line. The website and the app print these
// under every status a partner sees, so both always say the same.

const DAY_MS = 86_400_000;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** The admin's own words, or where to ask when none were written. */
const because = (note: string | null | undefined) => (note?.trim() ? `Reason: ${note.trim().replace(/[.\s]+$/, "")}.` : "Ask our team for the reason from Support.");

type ListingState = Pick<AgentListing, "selfListed" | "approvalStatus" | "isDelisted" | "listingExpiresAt" | "statusNote" | "isBooked">;

const planEnded = (l: Pick<ListingState, "listingExpiresAt">) => !!l.listingExpiresAt && l.listingExpiresAt.getTime() <= Date.now();

/** Hidden by the admin, not because its plan ended (the expiry job clears statusNote). Paying must not bring it back. */
export const isTakenDown = (l: Pick<ListingState, "isDelisted" | "listingExpiresAt" | "statusNote">) => l.isDelisted && (!!l.statusNote || !planEnded(l));

export type StatusInfo = { label: string; tone: "ok" | "wait" | "bad"; reason: string };

export function listingStatus(l: ListingState): StatusInfo {
  const until = l.listingExpiresAt;
  if (l.approvalStatus === "REJECTED") return { label: "Rejected", tone: "bad", reason: `Our team did not approve it, so buyers cannot see it. ${because(l.statusNote)}` };
  if (l.approvalStatus === "PENDING") {
    return l.selfListed
      ? { label: "Not paid", tone: "wait", reason: "The listing fee is not paid yet, so buyers cannot see it. Pay it and the property goes live at once." }
      : { label: "Being checked", tone: "wait", reason: "Our team is checking the details and photos. It goes live after that. You do not have to do anything." };
  }
  if (isTakenDown(l)) return { label: "Hidden", tone: "bad", reason: `Our team has hidden it from buyers. ${because(l.statusNote)}` };
  if (l.isDelisted || planEnded(l)) {
    return { label: "Ended", tone: "bad", reason: `The listing plan ended${until ? ` on ${day(until)}` : ""}, so buyers cannot see it. Renew it to show it again.` };
  }
  if (l.isBooked) return { label: "Booked", tone: "ok", reason: "A buyer has paid the booking amount, so nobody else can book it." };
  if (until) {
    const left = Math.ceil((until.getTime() - Date.now()) / DAY_MS);
    return left <= 7
      ? { label: "Ending soon", tone: "wait", reason: `The plan ends on ${day(until)} (${left} day${left === 1 ? "" : "s"} left). Renew it now so it stays live.` }
      : { label: "Live", tone: "ok", reason: `Buyers can see it. Live till ${day(until)}.` };
  }
  return { label: "Live", tone: "ok", reason: "Buyers can see it." };
}

type OwnerRequest = Pick<ListingRequest, "status" | "amount" | "agentSplit"> & { agentListing: ListingState | null };

/** An owner's request after the partner verified it: what it is waiting for now. */
export function requestStatus(r: OwnerRequest): StatusInfo {
  if (r.agentListing) return listingStatus(r.agentListing);
  if (r.status === "AWAITING_PAYMENT") {
    return { label: "Waiting for the owner", tone: "wait", reason: `You have verified it. The owner still has to pay ${rupees(r.amount)}; then ${rupees(r.agentSplit)} comes to your wallet.` };
  }
  return r.status === "CANCELLED"
    ? { label: "Closed", tone: "bad", reason: "This request was closed. Ask our team for the reason from Support." }
    : { label: "Done", tone: "ok", reason: "Our team has completed this request." };
}

/** A person the partner added under Leads & invites: how far our team has got with them. */
export function prospectStatus(p: Pick<PartnerProspect, "kind" | "status" | "stopReason" | "contactedAt" | "joinedAt" | "stoppedAt" | "adminNote" | "calledFrom">): StatusInfo {
  const note = p.adminNote?.trim() ? ` Note from our team: ${p.adminNote.trim()}` : "";
  if (p.status === "JOINED") {
    const how = p.stopReason !== "AUTO_MATCH" ? "Marked as joined" : p.kind === "CP_JOINING" ? "They became a Channel Partner with this number" : "They posted their property with this number";
    return { label: "Joined", tone: "ok", reason: `${how}${p.joinedAt ? ` on ${day(p.joinedAt)}` : ""}.${note}` };
  }
  if (p.status === "STOPPED") return { label: "Closed", tone: "bad", reason: `Our team closed this${p.stoppedAt ? ` on ${day(p.stoppedAt)}` : ""}.${note}` };
  if (p.calledFrom) {
    return { label: "Call them", tone: "wait", reason: `They called our office to join, from ${p.calledFrom}. Talk to them and register them with your link; you get the referral commission.${note}` };
  }
  return p.contactedAt
    ? { label: "Contacted", tone: "wait", reason: `Our team contacted them on ${day(p.contactedAt)}.${note}` }
    : { label: "New", tone: "wait", reason: `Our team has this number and will contact them.${note}` };
}

export function payoutReason(p: Pick<PayoutRequest, "status" | "netAmount" | "grossAmount" | "processedAt" | "paymentMode" | "note">): string {
  if (p.status === "PAID") {
    return `${rupees(p.netAmount)} was sent${p.processedAt ? ` on ${day(p.processedAt)}` : ""}${p.paymentMode ? ` by ${PAYMENT_MODE_LABELS[p.paymentMode]}` : ""}.`;
  }
  if (p.status === "REJECTED") return `Our team did not approve it. ${because(p.note)} ${rupees(p.grossAmount)} is back in your wallet.`;
  return `Our team is checking it. You will get ${rupees(p.netAmount)} after it is approved. You do not have to do anything.`;
}

export function bookingReason(b: Pick<PropertyBooking, "status" | "amount" | "note">): string {
  if (b.status === "PAID") return "Paid and booked. Call the buyer, fix a visit time and send the location. The property is now closed for other buyers.";
  if (b.status === "PENDING") return `Waiting for the buyer to pay ${rupees(b.amount)}. Send the payment link again or call the buyer. Do not hand over the property until it is paid.`;
  return `Our team ${b.status === "REFUNDED" ? "gave the money back to the buyer" : "cancelled this booking"}. ${because(b.note)} You do not have to do anything.`;
}

export function appointmentReason(a: Pick<VisitAppointment, "status" | "scheduledAt" | "followUpDueAt">): string {
  switch (a.status) {
    case "SCHEDULED":
      return a.scheduledAt.getTime() > Date.now()
        ? "The visit is still to come. Call the buyer before you go, and mark it done after the visit."
        : "The visit time has passed. Mark it done, or cancel it if it did not happen.";
    case "COMPLETED":
      return `The visit is done.${a.followUpDueAt ? ` Call the buyer again by ${day(a.followUpDueAt)}.` : ""}`;
    case "NO_SHOW":
      return "The buyer told us that you did not come, so other partners were called for this buyer.";
    default:
      return "This visit was cancelled from your account. You do not have to do anything.";
  }
}

const DEAL_REASON: Record<Deal["status"], string> = {
  ACTIVE: "The price is being discussed. Next: the buyer pays the token.",
  TOKEN_RECEIVED: "The token is paid. Next: sign the agreement.",
  AGREEMENT_DONE: "The agreement is signed. Our team confirms the registry, then the commission goes to both wallets.",
  REGISTRY_COMPLETED: "The registry is confirmed and the commission is shared.",
  CLOSED: "The deal is complete. Nothing is left to do.",
  CANCELLED: "This deal was cancelled.",
};
export const dealReason = (d: Pick<Deal, "status">): string => DEAL_REASON[d.status];

export function investorReason(i: Pick<InvestorProfile, "feeStatus" | "registrationFee" | "expiresAt">): string {
  if (i.feeStatus !== "PAID") return `The joining fee of ${rupees(i.registrationFee)} is not paid yet. The code is given after the payment.`;
  if (!i.expiresAt) return "The joining fee is paid.";
  return i.expiresAt.getTime() > Date.now() ? `The joining fee is paid. Valid till ${day(i.expiresAt)}.` : `The membership ended on ${day(i.expiresAt)}.`;
}

/** Null once the partner is approved and on a plan: nothing is left to explain. */
export function agentReason(a: Pick<AgentProfile, "status" | "rejectionReason" | "primeStatus"> & { documents: unknown[] }): string | null {
  if (a.status === "REJECTED") return `Our team did not approve your profile. ${because(a.rejectionReason)}`;
  if (a.status === "PENDING") {
    return a.documents.length
      ? "Our team is checking your documents (24-48 hours). Pay for your plan to get approved at once."
      : "Your documents are not uploaded yet. Upload them for our team to check, or pay for your plan to get approved at once.";
  }
  return a.primeStatus ? null : "You are approved, but your plan is not paid. Pay for it to get your partner code and buzzers.";
}

export function ticketReason(t: Pick<SupportTicket, "status" | "resolution">): string {
  if (t.status === "RESOLVED") return t.resolution?.trim() || "Our team has closed this ticket.";
  return t.status === "IN_REVIEW" ? "Our team is working on it and will reply here." : "Our team has got it and will reply here.";
}

type Counts = { properties: number; directAgents: number; investors: number };
export function targetReason(remaining: Counts, daysRemaining: number): string {
  const n = (count: number, one: string, many = `${one}s`) => (count > 0 ? `${count} more ${count === 1 ? one : many}` : null);
  const todo = [n(remaining.properties, "property", "properties"), n(remaining.directAgents, "channel partner"), n(remaining.investors, "referral partner")].filter(Boolean);
  return todo.length ? `Still to add in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"}: ${todo.join(", ")}.` : "You have met this target.";
}
