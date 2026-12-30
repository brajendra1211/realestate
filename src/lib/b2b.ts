// Words and rules of the partner-to-partner features, shared by the server and the website pages.
import type { BroadcastTxnType, DealStatus } from "@/generated/prisma";

/** Stored as the radius of a requirement that every partner can see. */
export const UNLIMITED_KM = 99_999;
export const BROADCAST_RADII = [5, 10, 15, UNLIMITED_KM];
export const radiusLabel = (km: number) => (km >= UNLIMITED_KM ? "Unlimited" : `${km} km`);

/** The radius to save, or null when it is not one of ours. App versions from before still offer 1 and 3 km. */
export function broadcastRadius(km: number): number | null {
  if (km === 1 || km === 3) return BROADCAST_RADII[0];
  return BROADCAST_RADII.includes(km) ? km : null;
}

export const FLAT_SIZES = ["1BHK", "2BHK", "3BHK", "4BHK", "Villa", "Plot"];

/** What the partner who posted wants, and what another partner answers. */
export const TXN: Record<BroadcastTxnType, { label: string; reply: string }> = {
  BUY: { label: "Wants to buy", reply: "I have this property" },
  RENT: { label: "Wants on rent", reply: "I have this property" },
  SELL: { label: "Wants to sell", reply: "I have a buyer" },
  LETOUT: { label: "Wants to rent out", reply: "I have a tenant" },
};

const BEFORE_REGISTRY: DealStatus[] = ["ACTIVE", "TOKEN_RECEIVED", "AGREEMENT_DONE"];

/** Partners move their deal up to the agreement. The registry pays both wallets, so only our team confirms it. */
export function canMoveDeal(by: "PARTNER" | "ADMIN", from: DealStatus, to: DealStatus): boolean {
  if (from === "ACTIVE" && (to === "TOKEN_RECEIVED" || to === "CANCELLED")) return true;
  if (from === "TOKEN_RECEIVED" && (to === "AGREEMENT_DONE" || to === "CANCELLED")) return true;
  if (by === "PARTNER") return false;
  if (to === "REGISTRY_COMPLETED" || to === "CANCELLED") return BEFORE_REGISTRY.includes(from);
  return from === "REGISTRY_COMPLETED" && to === "CLOSED";
}
