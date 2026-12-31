// Run: npx tsx scripts/check-journey.ts
import assert from "node:assert/strict";
import { buyerSteps, ownerSteps } from "../src/lib/journeySteps";

const at = (n: number) => new Date(n * 1000);
const owner = { status: "SEARCHING", purpose: "RENT", createdAt: at(1), acceptedAt: null, verifiedAt: null, paidAt: null, hasPartner: true, listing: null };
const seen = (steps: { label: string; done: boolean; text?: string }[]) => steps.map((s) => (s.done ? "x" : s.text ? "?" : "-")).join("");

assert.equal(seen(ownerSteps(owner, "now")), "x?---", "ringing partners");
assert.equal(seen(ownerSteps({ ...owner, status: "LINK_SENT", acceptedAt: at(2) }, "now")), "xx?--", "partner assigned");
assert.equal(seen(ownerSteps({ ...owner, status: "AWAITING_PAYMENT", acceptedAt: at(2), verifiedAt: at(3) }, "now")), "xxx?-", "verified, fee due");
const live = { ...owner, status: "SUBMITTED", paidAt: at(4), listing: { approvalStatus: "APPROVED", createdAt: at(5) } };
assert.equal(seen(ownerSteps(live, "now")), "xxxxx", "a rental is live once paid");
assert.deepEqual(ownerSteps(live, "now").at(-1)?.at, at(5));
assert.ok(!ownerSteps({ ...live, hasPartner: false }, "now").some((s) => s.label.includes("partner")), "listed by our team: no partner step");
assert.equal(seen(ownerSteps({ ...live, purpose: "SELL", listing: { approvalStatus: "PENDING", createdAt: at(5) } }, "now")), "xxxx?", "a sale waits for our team");
assert.deepEqual(ownerSteps({ ...owner, status: "ADMIN_DESK", purpose: "SELL", paidAt: at(2) }, "now").map((s) => s.label), ["Request sent", "Listing fee paid", "Checked by our team and live"]);
assert.equal(ownerSteps({ ...owner, paidAt: at(2) }, "now")[1].label, "Listing fee paid", "old requests were paid first");
assert.deepEqual(ownerSteps({ ...owner, status: "CANCELLED" }, "now"), []);

const buyer = { askedAt: at(1), partner: null, visit: null, bookedAt: null, gone: false, ringing: true, fmt: String };
const partner = { name: "Asha", since: at(2) };
assert.equal(seen(buyerSteps(buyer)), "x?---");
assert.equal(seen(buyerSteps({ ...buyer, partner })), "xx?--");
assert.equal(seen(buyerSteps({ ...buyer, partner, visit: { at: at(9), done: false } })), "xxx?-");
assert.equal(seen(buyerSteps({ ...buyer, partner, visit: { at: at(9), done: true } })), "xxxx?");
assert.equal(seen(buyerSteps({ ...buyer, partner, bookedAt: at(9) })), "xxx", "booked without a visit: nothing is left open");
assert.equal(seen(buyerSteps({ ...buyer, gone: true })), "x----", "no next step on a property that is gone");
console.log("ok");
