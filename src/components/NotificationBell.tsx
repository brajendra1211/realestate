"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";

const POLL_MS = 30_000;
const READ = "notifications:read";

/** The bell at the top of every panel, with a red dot while something is new. */
export function NotificationBell({ href, className }: { href: string; className: string }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/notifications?count=1", { cache: "no-store" });
        if (res.ok && !stopped) setUnread(((await res.json()) as { unread: number }).unread);
      } catch {
        /* offline: try again next time */
      }
    };
    const seen = () => setUnread(0);
    void check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener(READ, seen);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(READ, seen);
    };
  }, [pathname]);

  return (
    <Link href={href} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${className}`}>
      <Bell className="h-5 w-5" />
      {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#e11d2e] ring-2 ring-white" />}
    </Link>
  );
}

/** On the list itself: what it shows counts as read, and the dot goes away. */
export function MarkNotificationsRead({ at }: { at: string }) {
  useEffect(() => {
    void fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at }) })
      .then((res) => res.ok && window.dispatchEvent(new Event(READ)))
      .catch(() => {});
  }, [at]);
  return null;
}
