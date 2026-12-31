import { emitToAgent } from "@/lib/socket";
import { sendPushToUser } from "@/lib/push";

/** Tells one partner: a notification on the phone, and a banner on any partner page open on the website. */
export async function tellPartner(
  partner: { id: string; userId: string },
  title: string,
  body: string,
  /** Page to open on the website. */
  href: string,
  /** What the app opens on a tap. */
  data: { type: "requirement" } | { type: "broadcast" } | { type: "deal" } | { type: "broadcast-chat"; broadcastId: string; agentId: string; label: string },
) {
  emitToAgent(partner.id, "b2b:notice", { title, body, href });
  await sendPushToUser(partner.userId, { title, body }, { ...data, href }).catch((e) => console.error("b2b push failed", e));
}
