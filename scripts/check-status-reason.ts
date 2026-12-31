// Run: npx tsx scripts/check-status-reason.ts
// Every state a partner's listing can be in gives the right label, says why, and carries the admin's own reason.
import assert from "node:assert/strict";
import { agentReason, bookingReason, listingStatus, payoutReason, prospectStatus, targetReason } from "../src/lib/statusReason";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
const live = { selfListed: false, approvalStatus: "APPROVED" as const, isDelisted: false, listingExpiresAt: inDays(20), statusNote: null, isBooked: false };
const is = (l: Parameters<typeof listingStatus>[0], label: string, reason: RegExp) => {
  const s = listingStatus(l);
  assert.equal(s.label, label);
  assert.match(s.reason, reason);
};

is(live, "Live", /Live till/);
is({ ...live, listingExpiresAt: null }, "Live", /^Buyers can see it\.$/);
is({ ...live, listingExpiresAt: inDays(3) }, "Ending soon", /3 days left/);
is({ ...live, isBooked: true }, "Booked", /booking amount/);
is({ ...live, approvalStatus: "PENDING" }, "Being checked", /Our team is checking/);
is({ ...live, approvalStatus: "PENDING", selfListed: true }, "Not paid", /fee is not paid/);
is({ ...live, approvalStatus: "REJECTED", statusNote: "Photos are not clear." }, "Rejected", /Reason: Photos are not clear\.$/);
is({ ...live, approvalStatus: "REJECTED" }, "Rejected", /Support/);
is({ ...live, isDelisted: true, statusNote: "Wrong price" }, "Hidden", /Reason: Wrong price\.$/);
is({ ...live, isDelisted: true }, "Hidden", /Support/);
// The plan ended: with or without the expiry job having run, and never blamed on our team.
is({ ...live, isDelisted: true, listingExpiresAt: inDays(-2) }, "Ended", /plan ended on/);
is({ ...live, listingExpiresAt: inDays(-0.1) }, "Ended", /Renew it/);
// A reason left over from before the listing went live again is not shown.
is({ ...live, statusNote: "Old reason" }, "Live", /^(?!.*Old reason)/);

const lead = { kind: "CP_JOINING", status: "ACTIVE", stopReason: null, contactedAt: null, joinedAt: null, stoppedAt: null, adminNote: null, calledFrom: null };
assert.deepEqual(prospectStatus(lead), { label: "New", tone: "wait", reason: "Our team has this number and will contact them." });
assert.match(prospectStatus({ ...lead, contactedAt: new Date(), adminNote: "Call on Monday" }).reason, /contacted them on .*Note from our team: Call on Monday$/);
assert.match(prospectStatus({ ...lead, calledFrom: "Sector 62" }).reason, /called our office to join, from Sector 62\./);
assert.match(prospectStatus({ ...lead, status: "JOINED", stopReason: "AUTO_MATCH", joinedAt: new Date() }).reason, /became a Channel Partner/);
assert.match(prospectStatus({ ...lead, kind: "SALE", status: "JOINED", stopReason: "AUTO_MATCH" }).reason, /posted their property/);
assert.equal(prospectStatus({ ...lead, status: "STOPPED" }).label, "Closed");

const payout = { netAmount: 950, grossAmount: 1000, processedAt: null, paymentMode: null, note: "Bank name does not match" };
assert.match(payoutReason({ ...payout, status: "REJECTED" }), /Bank name does not match\. ₹1,000 is back in your wallet/);
assert.match(payoutReason({ ...payout, status: "PENDING" }), /₹950/);
assert.match(bookingReason({ status: "REFUNDED", amount: 500, note: "Buyer changed plan" }), /gave the money back.*Buyer changed plan/);
assert.match(agentReason({ status: "PENDING", rejectionReason: null, primeStatus: false, documents: [] })!, /Upload them/);
assert.equal(agentReason({ status: "APPROVED", rejectionReason: null, primeStatus: true, documents: [] }), null);
assert.equal(targetReason({ properties: 5, directAgents: 1, investors: 0 }, 12), "Still to add in 12 days: 5 more properties, 1 more channel partner.");
assert.equal(targetReason({ properties: 0, directAgents: 0, investors: 0 }, 12), "You have met this target.");
console.log("ok");
