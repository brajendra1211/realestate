import { prisma } from "@/lib/prisma";

export type BuzzLogInput = {
  event: "RING" | "STEP" | "SENT" | "SKIPPED" | "ACCEPT" | "CLOSED" | "ADMIN";
  source?: string;
  interestId?: string | null;
  agentListingId?: string | null;
  agentId?: string | null;
  agentCode?: string | null;
  city?: string | null;
  locality?: string | null;
  phase?: number | null;
  distanceKm?: number | null;
  result?: "OK" | "FAILED" | "SKIPPED";
  detail?: string;
};

/** Never throws and never slows the buzzer: a log line that cannot be written is simply dropped. */
export async function logBuzz(rows: BuzzLogInput | BuzzLogInput[]) {
  const data = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ ...r, detail: r.detail?.slice(0, 1000) }));
  if (data.length === 0) return;
  try {
    await prisma.buzzLog.createMany({ data });
  } catch (e) {
    console.error("buzz log failed", e);
  }
}
