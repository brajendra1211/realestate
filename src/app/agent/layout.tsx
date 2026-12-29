import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PortalSidebar } from "@/components/PortalSidebar";
import { LogoutButton } from "@/components/LogoutButton";
import { ShopScanAlertListener } from "@/components/agent/ShopScanAlertListener";
import { OwnerRequestBuzzer } from "@/components/agent/OwnerRequestBuzzer";

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session || session.user.role !== "AGENT") redirect("/login");

  const agentProfile = await prisma.agentProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true, agentCode: true, primeStatus: true },
  });
  const note = [agentProfile?.agentCode, agentProfile?.primeStatus && "Prime active"].filter(Boolean).join(" · ") || "Channel partner";

  return (
    <div className="flex min-h-[calc(100vh-68px)] bg-canvas">
      {agentProfile && <ShopScanAlertListener agentProfileId={agentProfile.id} />}
      {agentProfile && <OwnerRequestBuzzer />}
      <PortalSidebar
        role="AGENT"
        name={session.user.name ?? "Channel partner"}
        note={note}
        logoutButton={
          <LogoutButton className="w-full cursor-pointer rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50" />
        }
      />
      <div className="portal min-w-0 flex-1">{children}</div>
    </div>
  );
}
