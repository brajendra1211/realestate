// Run: npx tsx scripts/check-listing-payment.ts
// When a partner has to pay for a listing (always before it goes live, then again when it ends) and who gets the fee.
import assert from "node:assert/strict";
import { splitListingFee } from "../src/lib/commission";
import { listingPaymentDue } from "../src/lib/selfListing";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
const base = { selfListed: true, approvalStatus: "APPROVED" as const, isDelisted: false, listingExpiresAt: inDays(20), statusNote: null };

assert.equal(listingPaymentDue({ ...base, approvalStatus: "PENDING" }), "FIRST");
assert.equal(listingPaymentDue(base), null);
assert.equal(listingPaymentDue({ ...base, listingExpiresAt: inDays(6) }), "RENEWAL");
assert.equal(listingPaymentDue({ ...base, isDelisted: true, listingExpiresAt: inDays(-1) }), "RENEWAL");
assert.equal(listingPaymentDue({ ...base, selfListed: false, isDelisted: true, listingExpiresAt: inDays(-1) }), "RENEWAL");
// Hidden by our team: paying must not bring it back, not even after the plan has ended.
assert.equal(listingPaymentDue({ ...base, isDelisted: true }), null);
assert.equal(listingPaymentDue({ ...base, isDelisted: true, statusNote: "Fake photos", listingExpiresAt: inDays(-1) }), null);
// Not approved, or an owner's property the team is still checking: no money is taken.
assert.equal(listingPaymentDue({ ...base, approvalStatus: "REJECTED", isDelisted: true }), null);
assert.equal(listingPaymentDue({ ...base, selfListed: false, approvalStatus: "PENDING", listingExpiresAt: inDays(1) }), null);

assert.deepEqual(splitListingFee(249, { listingAgentShare: 240 }), { fee: 249, agent: 240, company: 9 });
// A fee set below the partner's share never pays out more than was collected.
assert.deepEqual(splitListingFee(200, { listingAgentShare: 240 }), { fee: 200, agent: 200, company: 0 });
console.log("ok");
process.exit(0);
