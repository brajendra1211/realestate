import Link from "next/link";
import { Bell } from "lucide-react";
import { MarkNotificationsRead } from "@/components/NotificationBell";
import { KEEP_DAYS, listNotifications } from "@/lib/notifications";

const dt = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Every notification of the signed-in person, the new ones marked. Opening it makes them read. */
export async function NotificationList({ user }: { user: { id: string; role: string } }) {
  const at = new Date().toISOString();
  const items = await listNotifications(user.id, user.role);
  return (
    <>
      <MarkNotificationsRead at={at} />
      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <Bell className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-600">No notifications yet. Every new one is kept here.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => {
            const card = `block rounded-2xl border p-4 ${n.read ? "border-slate-200 bg-white" : "border-brand-200 bg-brand-50"}`;
            const text = (
              <>
                <span className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#e11d2e]" />}
                  <span className="min-w-0 flex-1 font-bold text-ink">
                    {n.title}
                    {!n.read && <span className="sr-only"> (new)</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{dt(n.createdAt)}</span>
                </span>
                <span className="mt-1 block whitespace-pre-line break-words text-sm text-slate-700">{n.body}</span>
              </>
            );
            return (
              <li key={n.id}>
                {n.href ? (
                  <Link href={n.href} className={`${card} transition hover:border-brand-600`}>
                    {text}
                    <span className="mt-2 block text-sm font-semibold text-brand-700">Open</span>
                  </Link>
                ) : (
                  <div className={card}>{text}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-slate-500">Notifications are kept for {KEEP_DAYS} days.</p>
    </>
  );
}
