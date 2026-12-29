import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PortalSidebar } from "@/components/PortalSidebar";
import { LogoutButton } from "@/components/LogoutButton";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  SUBADMIN: "Sub-admin",
};

const ALLOWED_ROLES = new Set(["OWNER", "SUBADMIN", "ADMIN"]);

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");
  // This dashboard is for listers (owner/dealer/sub-admin) only — AGENT,
  // INVESTOR, and BUYER have their own portals. Without this guard, those
  // roles could open e.g. /dashboard/properties/new directly, where a
  // Prisma query assumes the role is a valid listing-plan role and crashes
  // instead of cleanly redirecting.
  if (!ALLOWED_ROLES.has(session.user.role)) redirect("/");

  return (
    <div className="flex min-h-[calc(100vh-68px)] bg-canvas">
      <PortalSidebar
        role={session.user.role}
        name={session.user.name ?? "Account"}
        note={ROLE_LABELS[session.user.role] ?? session.user.role}
        logoutButton={
          <LogoutButton className="w-full cursor-pointer rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50" />
        }
      />
      <div className="portal min-w-0 flex-1">{children}</div>
    </div>
  );
}
