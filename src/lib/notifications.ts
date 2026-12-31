import { prisma } from "@/lib/prisma";

// Everything a person is told (by push, WhatsApp, email or only here) is kept for the bell in their panel.

export const KEEP_DAYS = 90;
const SHOWN = 100;

/** Text just saved for somebody: most messages go out twice, as a push and on WhatsApp, with the same words. */
const recent = new Map<string, number>();

/** Never throws: a message must still go out when it could not be kept. */
export async function saveNotification(userId: string, title: string, body: string, data?: Record<string, string>) {
  const key = `${userId}|${body}`;
  const now = Date.now();
  if (now - (recent.get(key) ?? 0) < 60_000) return;
  if (recent.size > 5000) recent.clear();
  recent.set(key, now);
  await prisma.userNotification
    .create({ data: { userId, title: title.slice(0, 190), body, data } })
    .catch((e) => console.error("notification not saved", e));
}

/** A line in every admin's bell. */
export async function tellAdmins(title: string, body: string, href: string) {
  try {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    await Promise.all(admins.map((a) => saveNotification(a.id, title, body, { href })));
  } catch (e) {
    console.error("admins not told", e);
  }
}

const PARTNER_PAGE: Record<string, string> = {
  "listing-request": "/agent/owner-requests",
  "owner-assigned": "/agent/owner-requests",
  "buyer-interest": "/agent/buyer-leads",
  "buyer-assigned": "/agent/buyer-leads",
  "partner-changed": "/agent/buyer-leads",
  dispatch: "/agent/dispatch",
  appointment: "/agent/appointments",
  prospect: "/agent/prospects",
  task: "/agent/tasks",
};

/** The page of the website a notification is about, when there is one. */
export function notificationHref(data: unknown, role: string): string | null {
  const d = (data ?? {}) as Record<string, string | undefined>;
  if (d.href) return d.href;
  if (d.type === "cart_share" && d.token) return `/cart/${d.token}`;
  if (role === "AGENT") return PARTNER_PAGE[d.type ?? ""] ?? null;
  return d.type === "listing-request" && d.requestId ? `/list-property/request/${d.requestId}` : null;
}

export const unreadCount = (userId: string) => prisma.userNotification.count({ where: { userId, readAt: null } });

/** The newest first; this person's old ones are cleared on the way. */
export async function listNotifications(userId: string, role: string) {
  await prisma.userNotification.deleteMany({ where: { userId, createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
  const rows = await prisma.userNotification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: SHOWN });
  return rows.map((n) => ({ id: n.id, title: n.title, body: n.body, data: n.data, href: notificationHref(n.data, role), read: n.readAt !== null, createdAt: n.createdAt }));
}

/** `before`: when the list was loaded, so one that arrived since stays new. */
export async function markNotificationsRead(userId: string, before: Date) {
  await prisma.userNotification.updateMany({ where: { userId, readAt: null, createdAt: { lte: before } }, data: { readAt: new Date() } });
}
