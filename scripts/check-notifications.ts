// Run: npx tsx scripts/check-notifications.ts (needs the local database; its own rows are removed at the end)
// Everything a person is told is kept once, for that person only, until it is read or old. Nothing is sent out.
import "dotenv/config";
import assert from "node:assert/strict";

assert.match(process.env.DATABASE_URL ?? "", /@(localhost|127\.0\.0\.1)[:/]/, "only for a local database");
// Settings only of this run: no push, WhatsApp or email leaves the computer.
for (const k of Object.keys(process.env)) if (/^(FIREBASE|WHATSAPP|META|SMTP|MAIL|EMAIL|RESEND)/.test(k)) delete process.env[k];

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { listNotifications, markNotificationsRead, notificationHref, saveNotification, unreadCount } = await import("../src/lib/notifications");
  const { sendPushToUser } = await import("../src/lib/push");
  const { notifyUser } = await import("../src/lib/notify");
  const tag = `zznotif${Date.now()}`;
  const person = (name: string) => prisma.user.create({ data: { name: `${tag} ${name}`, role: "AGENT" }, select: { id: true } });
  const [a, b] = await Promise.all([person("A"), person("B")]);
  try {
    // A push and the same words on WhatsApp are one notification, and it knows what to open.
    await sendPushToUser(a.id, { title: "Lead", body: "A buyer" }, { type: "buyer-interest", interestId: "x" });
    await notifyUser({ id: a.id, phone: null, email: null }, "A buyer", "Lead");
    await notifyUser({ id: a.id, phone: null, email: null }, "Paid ₹249", "Payment");
    await saveNotification(b.id, "Lead", "A buyer");
    const list = await listNotifications(a.id, "AGENT");
    assert.deepEqual(list.map((n) => [n.body, n.read, n.href]).sort(), [["A buyer", false, "/agent/buyer-leads"], ["Paid ₹249", false, null]]);

    // One that comes after the list was opened stays new, and nobody else's are touched.
    const opened = new Date();
    await prisma.userNotification.create({ data: { userId: a.id, title: "Later", body: "Later", createdAt: new Date(opened.getTime() + 1000) } });
    await markNotificationsRead(a.id, opened);
    assert.deepEqual([await unreadCount(a.id), await unreadCount(b.id)], [1, 1]);

    // Old ones go, only this person's.
    const old = new Date(Date.now() - 91 * 86_400_000);
    await prisma.userNotification.updateMany({ where: { userId: { in: [a.id, b.id] } }, data: { createdAt: old } });
    assert.equal((await listNotifications(a.id, "AGENT")).length, 0);
    assert.equal(await prisma.userNotification.count({ where: { userId: b.id } }), 1);

    // A person who is gone does not stop the message.
    await saveNotification("no-such-user", "x", "x");
    assert.equal(notificationHref({ type: "listing-request", requestId: "r1" }, "OWNER"), "/list-property/request/r1");
    assert.equal(notificationHref({ type: "broadcast-chat", href: "/agent/broadcast/1/chat/2" }, "AGENT"), "/agent/broadcast/1/chat/2");
    assert.equal(notificationHref(null, "BUYER"), null);
    console.log("notifications ok");
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    assert.equal(await prisma.userNotification.count({ where: { userId: { in: [a.id, b.id] } } }), 0);
    await prisma.$disconnect();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
