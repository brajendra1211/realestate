// Run: npx tsx scripts/check-one-partner.ts
import assert from "node:assert/strict";
import { buyerPartner, UNANSWERED_HOLD_MS } from "../src/lib/buyerPartner";

const now = 1_000_000_000_000;
const ago = (ms: number) => new Date(now - ms);
const took = (name: string, ms: number, active = true) => ({ at: ago(ms), active, partner: { name } });
const buzz = (title: string, startedAgo: number, acceptances: ReturnType<typeof took>[] = [], booked = false) => ({ title, booked, startedAt: ago(startedAgo), acceptances });
const name = (buzzes: ReturnType<typeof buzz>[]) => buyerPartner(buzzes, now)?.partner?.name;
const DAY = UNANSWERED_HOLD_MS;

assert.equal(buyerPartner([], now), null, "a new buyer may ring");
assert.equal(name([buzz("X", 10 * DAY, [took("A", 10 * DAY)])]), "A", "the partner stays, however old the buzz is");
assert.deepEqual(buyerPartner([buzz("X", DAY - 1)], now), { partner: null, waitingFor: "X" }, "still looking for a partner");
assert.equal(buyerPartner([buzz("X", DAY)], now), null, "nobody accepted for a day: ring elsewhere");
assert.equal(buyerPartner([buzz("X", -5000)], now)?.waitingFor, "X", "held until the morning counts as open");
assert.equal(buyerPartner([buzz("X", 1, [took("A", 1)], true)], now), null, "booked: free to ring again");
assert.equal(buyerPartner([buzz("X", 1, [took("A", 1, false)])], now), null, "that partner is not active any more");
assert.equal(name([buzz("X", 9, [took("A", 9), took("C", 2)]), buzz("Y", 5, [took("B", 5)])]), "C", "the last one assigned is the partner");
// A payment on a partner's QR code counts like a buzz that partner took (see partnerOfBuyer).
assert.equal(name([buzz("X", 9, [took("B", 9)]), buzz("QR", 2, [took("A", 2)])]), "A", "paid on another partner's QR later");
console.log("ok");
