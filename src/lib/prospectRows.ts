import { prisma } from "@/lib/prisma";
import { inviteText, listProspects } from "@/lib/prospects";
import { getSiteSettings } from "@/lib/site-settings";
import { prospectStatus } from "@/lib/statusReason";
import type { ProspectRow, ProspectKind } from "@/components/agent/ProspectBoard";

/** The partner's board rows, ready for the ProspectBoard client component. */
export async function prospectRowsFor(agentId: string): Promise<ProspectRow[]> {
  const [rows, agent, { siteName }] = await Promise.all([
    listProspects(agentId),
    prisma.agentProfile.findUniqueOrThrow({ where: { id: agentId }, select: { agentCode: true, user: { select: { name: true } } } }),
    getSiteSettings(),
  ]);
  return rows.map((p) => ({
    id: p.id,
    kind: p.kind as ProspectKind,
    name: p.name,
    phone: p.phone,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
    statusInfo: prospectStatus(p),
    invite: p.calledFrom && p.status === "ACTIVE" ? inviteText({ ...p, agentCode: agent.agentCode, partner: agent.user.name ?? "Partner" }, siteName) : null,
  }));
}
