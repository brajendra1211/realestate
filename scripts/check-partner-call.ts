// Run: npx tsx scripts/check-partner-call.ts (needs the local database; its own rows are removed at the end)
// A person who called the office is given to a partner near them, and that partner becomes the referrer.
import "dotenv/config";
import assert from "node:assert/strict";

assert.match(process.env.DATABASE_URL ?? "", /@(localhost|127\.0\.0\.1)[:/]/, "only for a local database");
// Settings only of this run: no push, WhatsApp or email leaves the computer.
for (const k of Object.keys(process.env)) if (/^(FIREBASE|WHATSAPP|META|SMTP|MAIL|EMAIL|RESEND)/.test(k)) delete process.env[k];

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { addProspect, linkProspectReferrer, partnersNear, updateProspectByAdmin } = await import("../src/lib/prospects");
  const { prospectRowsFor } = await import("../src/lib/prospectRows");
  const tag = `zzcall${Date.now()}`;
  const phone = `6${String(Date.now()).slice(-9)}`;
  // A point in the sea, so no real partner is near.
  const partner = (n: string, latitude: number, primeStatus = true) =>
    prisma.agentProfile.create({
      data: { agentCode: `${tag}${n}`, status: "APPROVED", primeStatus, shopLatitude: latitude, shopLongitude: 69, user: { create: { name: `${tag} ${n}`, role: "AGENT" } } },
    });
  const [far, near, unpaid, away] = await Promise.all([partner("far", 15.3), partner("near", 15.1), partner("unpaid", 15, false), partner("away", 17)]);
  const joiner = await prisma.agentProfile.create({ data: { user: { create: { name: `${tag} new`, role: "AGENT", phone } } } });
  try {
    const found = await partnersNear({ latitude: 15, longitude: 69 });
    assert.deepEqual(found.map((p) => p.id), [near.id, far.id], "nearest first; not the unpaid one, not the one 220 km away");

    const person = { kind: "CP_JOINING", name: "Ravi", phone };
    const lead = await addProspect(near.id, person, "Sector 62, Noida");
    const [row] = await prospectRowsFor(near.id);
    assert.equal(row.statusInfo.label, "Call them");
    assert.ok(row.invite?.includes(`/register/agent?ref=${tag}near`), "the invite carries the partner's own code");
    const told = await prisma.userNotification.findMany({ where: { userId: near.userId } });
    assert.equal(told.length, 1);
    assert.ok(told[0].body.includes(phone));

    // One partner at a time; after closing, the next one gets the person and the referral.
    await assert.rejects(addProspect(far.id, person, "Noida"), /near.* already has this number/);
    await updateProspectByAdmin(lead.id, "CLOSED", "");
    assert.equal((await prospectRowsFor(near.id))[0].invite, null);
    await assert.rejects(addProspect(near.id, person, "Noida"), /had this number before/);
    await addProspect(far.id, person, "Noida");
    assert.equal(await linkProspectReferrer(joiner.id), far.id);

    // One a partner adds is still our team's to contact.
    await addProspect(near.id, { kind: "SALE", name: "Owner", phone });
    assert.equal((await prospectRowsFor(near.id)).find((r) => r.kind === "SALE")?.invite, null);
  } finally {
    await prisma.userNotification.deleteMany({ where: { body: { contains: phone } } });
    await prisma.agentProfile.updateMany({ where: { id: joiner.id }, data: { referringAgentId: null } });
    await prisma.user.deleteMany({ where: { id: { in: [far, near, unpaid, away, joiner].map((a) => a.userId) } } });
  }
  console.log("ok");
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
