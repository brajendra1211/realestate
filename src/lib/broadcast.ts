import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { PLACE_SELECT, agentPlaces, findNearbyAgents, nearestKm } from "@/lib/agentGeo";
import { emitToChatThread } from "@/lib/socket";
import { haversineDistanceKm } from "@/lib/geo";
import { formatINR } from "@/lib/format";
import { TXN, UNLIMITED_KM, broadcastRadius } from "@/lib/b2b";
import { tellPartner } from "@/lib/b2bNotice";
import type { Broadcast, BroadcastTxnType } from "@/generated/prisma";

/** `message` is a code; [broadcastErrorText] is what the partner reads. */
export class BroadcastServiceError extends Error {}

const ERROR_TEXT: Record<string, string> = {
  validation: "Fill in the flat size and the budget.",
  radius: "Choose a radius from the list.",
  budget: "The lowest budget cannot be more than the highest one.",
  budgetTooBig: "The budget can be at most ₹214 crore.",
  noLocation: "Your shop has no location yet. Open the app once with location on, then try again.",
  notFound: "This requirement was not found.",
  closed: "This requirement is closed now.",
  ownBroadcast: "This is your own requirement.",
  notParticipant: "This chat opens after a partner answers the requirement.",
  emptyMessage: "Type a message first.",
  longMessage: "This message is too long.",
};
export const broadcastErrorText = (code: string) => ERROR_TEXT[code] ?? "Something went wrong. Please try again.";

const MAX_NOTIFY = 500; // shortcut: the nearest 500 partners are told; use a queue once there are more than that
const NOTIFY_AT_ONCE = 20;
const MAX_INT = 2_147_483_647;

export type CreateBroadcastInput = {
  radiusKm: number;
  society?: string | null;
  flatSize: string;
  txnType: BroadcastTxnType;
  budgetMin: number;
  budgetMax: number;
};

/** "Wants to buy: 2BHK in Sector 62" */
const summary = (b: Pick<Broadcast, "txnType" | "flatSize" | "society">) => `${TXN[b.txnType].label}: ${b.flatSize}${b.society ? ` in ${b.society}` : ""}`;

// B2B requirement (§3.6): shown and notified to every paid partner within the radius of the posting partner's shop.
export async function createBroadcast(agentProfileId: string, input: CreateBroadcastInput) {
  const flatSize = input.flatSize.trim().slice(0, 60);
  const radiusKm = broadcastRadius(input.radiusKm);
  const budgetMin = Math.round(input.budgetMin);
  const budgetMax = Math.round(input.budgetMax);
  if (!flatSize || !Object.hasOwn(TXN, input.txnType) || !(budgetMin >= 0) || !(budgetMax > 0)) throw new BroadcastServiceError("validation");
  if (radiusKm == null) throw new BroadcastServiceError("radius");
  if (budgetMin > budgetMax) throw new BroadcastServiceError("budget");
  if (budgetMax > MAX_INT) throw new BroadcastServiceError("budgetTooBig");

  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { agentCode: true, ...PLACE_SELECT } });
  if (!agent) throw new BroadcastServiceError("notFound");
  const [place] = agentPlaces(agent);
  if (!place) throw new BroadcastServiceError("noLocation");

  const broadcast = await prisma.broadcast.create({
    data: { agentId: agentProfileId, ...place, radiusKm, society: input.society?.trim().slice(0, 120) || null, flatSize, txnType: input.txnType, budgetMin, budgetMax },
  });
  // Not awaited: posting does not wait for up to 500 notifications.
  void tellNearbyPartners(broadcast).catch((e) => console.error("broadcast alert failed", e));
  return broadcast;
}

export async function tellNearbyPartners(broadcast: Broadcast) {
  const near = broadcast.radiusKm >= UNLIMITED_KM ? null : await findNearbyAgents(broadcast.latitude, broadcast.longitude, broadcast.radiusKm, MAX_NOTIFY, [broadcast.agentId]);
  const partners = await prisma.agentProfile.findMany({
    where: { id: near ? { in: near.map((n) => n.agentProfileId) } : { not: broadcast.agentId }, status: "APPROVED", primeStatus: true },
    select: { id: true, userId: true },
    take: MAX_NOTIFY,
  });
  const body = `${summary(broadcast)}, ${formatINR(broadcast.budgetMin)} to ${formatINR(broadcast.budgetMax)}. ${TXN[broadcast.txnType].reply}? Tap to answer.`;
  for (let i = 0; i < partners.length; i += NOTIFY_AT_ONCE) {
    await Promise.all(partners.slice(i, i + NOTIFY_AT_ONCE).map((p) => tellPartner(p, "Requirement from a partner", body, "/agent/broadcast", { type: "broadcast" })));
  }
  return partners.map((p) => p.id);
}

/** Areas to offer while posting a requirement. */
export async function getSocietiesNearAgent(agentProfileId: string, radiusKm: number) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: PLACE_SELECT });
  const place = agent && agentPlaces(agent)[0];
  return place ? getSocietiesNearPoint(place.latitude, place.longitude, radiusKm) : [];
}

export async function getSocietiesNearPoint(latitude: number, longitude: number, radiusKm: number) {
  const properties = await prisma.masterProperty.findMany({
    where: { locality: { not: null } },
    select: { locality: true, latitude: true, longitude: true },
  });
  const localities = new Set<string>();
  for (const property of properties) {
    if (!property.locality) continue;
    if (haversineDistanceKm({ latitude, longitude }, { latitude: property.latitude, longitude: property.longitude }) <= radiusKm) {
      localities.add(property.locality);
    }
  }
  return Array.from(localities).sort();
}

// The answer to a requirement: opens the chat between the two partners. Answering twice changes nothing.
export async function respondToBroadcast(broadcastId: string, agentProfileId: string) {
  const [broadcast, me, before] = await Promise.all([
    prisma.broadcast.findUnique({ where: { id: broadcastId }, include: { agent: { select: { id: true, userId: true, user: { select: { id: true, phone: true, email: true } } } } } }),
    prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: { agentCode: true } }),
    prisma.broadcastResponse.findUnique({ where: { broadcastId_agentId: { broadcastId, agentId: agentProfileId } } }),
  ]);
  if (!broadcast || !me) throw new BroadcastServiceError("notFound");
  if (broadcast.agentId === agentProfileId) throw new BroadcastServiceError("ownBroadcast");
  if (before) return before;
  if (broadcast.status !== "OPEN") throw new BroadcastServiceError("closed");

  const response = await prisma.broadcastResponse.upsert({
    where: { broadcastId_agentId: { broadcastId, agentId: agentProfileId } },
    update: {},
    create: { broadcastId, agentId: agentProfileId },
  });

  const label = me.agentCode ?? "Partner";
  const text = `${label} answered "${TXN[broadcast.txnType].reply}" to your requirement (${summary(broadcast)}). Open the chat to talk.`;
  await Promise.all([
    tellPartner(broadcast.agent, "Answer to your requirement", text, `/agent/broadcast/${broadcastId}/chat/${agentProfileId}`, { type: "broadcast-chat", broadcastId, agentId: agentProfileId, label }),
    notifyUser(broadcast.agent.user, text, "Answer to your requirement").catch(() => {}),
  ]);
  return response;
}

/** The requirement two partners talk about. Only its poster and a partner who answered it have a chat. */
export async function chatPair(broadcastId: string, meId: string, otherId: string) {
  const broadcast = await prisma.broadcast.findUnique({
    where: { id: broadcastId },
    include: { responses: { where: { agentId: { in: [meId, otherId] } }, select: { agentId: true } } },
  });
  if (!broadcast) throw new BroadcastServiceError("notFound");
  const answeredBy = broadcast.agentId === meId ? otherId : broadcast.agentId === otherId ? meId : null;
  if (!broadcast.responses.some((r) => r.agentId === answeredBy)) throw new BroadcastServiceError("notParticipant");
  return broadcast;
}

export async function sendAgentChatMessage(broadcastId: string, fromAgentId: string, toAgentId: string, message: string) {
  const text = message.trim();
  if (!text) throw new BroadcastServiceError("emptyMessage");
  if (text.length > 2000) throw new BroadcastServiceError("longMessage");
  await chatPair(broadcastId, fromAgentId, toAgentId);

  const [chatMessage, from, to] = await Promise.all([
    prisma.agentChatMessage.create({ data: { broadcastId, fromAgentId, toAgentId, message: text } }),
    prisma.agentProfile.findUniqueOrThrow({ where: { id: fromAgentId }, select: { agentCode: true } }),
    prisma.agentProfile.findUniqueOrThrow({ where: { id: toAgentId }, select: { id: true, userId: true } }),
  ]);

  emitToChatThread(broadcastId, fromAgentId, toAgentId, "chat:message", chatMessage);
  const label = from.agentCode ?? "Partner";
  void tellPartner(to, `Message from ${label}`, text.slice(0, 140), `/agent/broadcast/${broadcastId}/chat/${fromAgentId}`, { type: "broadcast-chat", broadcastId, agentId: fromAgentId, label });
  return chatMessage;
}

export async function getChatThread(broadcastId: string, meId: string, otherId: string) {
  await chatPair(broadcastId, meId, otherId);
  // Its messages are being read here, so they are not news in the bell any more.
  await prisma.userNotification.updateMany({
    where: {
      user: { agentProfile: { id: meId } },
      readAt: null,
      AND: [{ data: { path: "$.broadcastId", equals: broadcastId } }, { data: { path: "$.agentId", equals: otherId } }],
    },
    data: { readAt: new Date() },
  });
  return prisma.agentChatMessage.findMany({
    where: {
      broadcastId,
      OR: [
        { fromAgentId: meId, toAgentId: otherId },
        { fromAgentId: otherId, toAgentId: meId },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
}

/** Open requirements this partner can see, newest first, and every one they answered (so its chat stays reachable). */
export async function getBroadcastsForAgent(agentProfileId: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentProfileId }, select: PLACE_SELECT });
  if (!agent) return [];
  const mine = { agentId: agentProfileId };
  const broadcasts = await prisma.broadcast.findMany({
    where: { agentId: { not: agentProfileId }, OR: [{ status: "OPEN" }, { responses: { some: mine } }] },
    // Only this partner's own answer: who else answered is the poster's business.
    include: { agent: { select: { agentCode: true } }, responses: { where: mine, select: { agentId: true } } },
    orderBy: { createdAt: "desc" },
  });

  const places = agentPlaces(agent);
  return broadcasts
    .map(({ responses, ...b }) => ({ ...b, responded: responses.length > 0, distanceKm: nearestKm(b, places) }))
    .filter((b) => b.responded || b.radiusKm >= UNLIMITED_KM || (b.distanceKm != null && b.distanceKm <= b.radiusKm));
}

export async function getOwnBroadcasts(agentProfileId: string) {
  return prisma.broadcast.findMany({
    where: { agentId: agentProfileId },
    include: {
      responses: { include: { agent: { select: { agentCode: true, user: { select: { name: true } } } } } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function closeBroadcast(broadcastId: string, agentProfileId: string) {
  const result = await prisma.broadcast.updateMany({
    where: { id: broadcastId, agentId: agentProfileId },
    data: { status: "CLOSED" },
  });
  if (result.count === 0) throw new BroadcastServiceError("notFound");
}
