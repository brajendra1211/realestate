import { listProspects, prospectSummary } from "@/lib/prospects";
import type { ProspectRow, ProspectKind } from "@/components/agent/ProspectBoard";

/** The partner's board rows, ready for the ProspectBoard client component. */
export async function prospectRowsFor(agentId: string): Promise<ProspectRow[]> {
  return (await listProspects(agentId)).map((p) => {
    const s = prospectSummary(p);
    return {
      id: p.id,
      kind: p.kind as ProspectKind,
      name: p.name,
      phone: p.phone,
      status: p.status,
      stopReason: p.stopReason,
      createdAt: p.createdAt.toISOString(),
      sent: s.sent,
      total: s.total,
      nextAt: s.nextAt?.toISOString() ?? null,
    };
  });
}
