import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { NotificationList } from "@/components/NotificationList";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const session = await auth();
  if (!session) redirect("/login?next=/notifications");
  if (session.user.role === "ADMIN") redirect("/admin/notifications");
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="mb-5 text-2xl font-bold text-ink">Notifications</h1>
      <NotificationList user={session.user} />
    </div>
  );
}
