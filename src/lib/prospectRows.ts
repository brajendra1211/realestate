import { listProspects } from "@/lib/prospects";
import { prospectStatus } from "@/lib/statusReason";
import type { ProspectRow, ProspectKind } from "@/components/agent/ProspectBoard";

/** The partner's board rows, ready for the ProspectBoard client component. */
export async function prospectRowsFor(agentId: string): Promise<ProspectRow[]> {
  return (await listProspects(agentId)).map((p) => ({
    id: p.id,
    kind: p.kind as ProspectKind,
    name: p.name,
    phone: p.phone,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
    statusInfo: prospectStatus(p),
  }));
}
