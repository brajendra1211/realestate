import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prospectWhere, readProspectFilters } from "@/lib/prospectFilter";
import { isProspectKind, prospectState, PROSPECT_KIND_LABEL, PROSPECT_STATE_LABEL } from "@/lib/prospects";
import { xlsxFile } from "@/lib/xlsx";

/** The people on "Partner leads & invites" (same filters, all of them) as an Excel file for the calling team. */
export async function GET(request: NextRequest) {
  // The admin layout does not cover a route handler, so the same rule is checked here.
  const session = await auth();
  if (session?.user.role !== "ADMIN") return new Response("Not allowed", { status: 403 });

  const f = readProspectFilters(Object.fromEntries(request.nextUrl.searchParams));
  const people = await prisma.partnerProspect.findMany({
    where: prospectWhere(f),
    orderBy: { createdAt: "desc" },
    include: { agent: { select: { agentCode: true, user: { select: { name: true } } } } },
  });
  const file = xlsxFile(
    "Leads",
    [["No.", 6], ["Name", 24], ["Mobile", 14], ["Lead for", 26], ["Status", 12], ["Channel Partner", 24], ["Partner code", 16], ["Added on", 24], ["Note", 40]],
    people.map((p, i) => [
      String(i + 1),
      p.name,
      p.phone.slice(-10),
      isProspectKind(p.kind) ? PROSPECT_KIND_LABEL[p.kind] : p.kind,
      PROSPECT_STATE_LABEL[prospectState(p)],
      p.agent.user.name ?? "",
      p.agent.agentCode ?? "",
      p.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }),
      p.adminNote ?? "",
    ]),
  );
  const name = ["partner-leads", f.kind && PROSPECT_KIND_LABEL[f.kind].toLowerCase().replace(/\W+/g, "-"), f.from && `from-${f.from}`, f.to && `to-${f.to}`].filter(Boolean).join("-");
  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
