import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPage } from "@/components/admin/ui";
import { NotificationList } from "@/components/NotificationList";

export default async function AdminNotificationsPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN") redirect("/login");
  return (
    <AdminPage title="Notifications" description="New partner leads, buyer requirements, sell requests, payouts, support tickets and new partners.">
      <NotificationList user={session.user} />
    </AdminPage>
  );
}
