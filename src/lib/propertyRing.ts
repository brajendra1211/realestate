import { prisma } from "@/lib/prisma";
import { emitToAgent } from "@/lib/socket";
import { sendPushToUser } from "@/lib/push";
import { isQuietHours } from "@/lib/quietHours";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { buzzElsewhere } from "@/lib/buyerInterest";

export class PropertyRingError extends Error {}

// Per buyer, per saved property. A rolling 24h window (counted from
// PropertyRingLog rows) rather than a calendar-day reset, same convention
// as canSwitchAgent's since24h in src/lib/agentSwitch.ts.
const MAX_RINGS_PER_DAY = 50;
const RING_WINDOW_MS = 24 * 60 * 60 * 1000;

const AGENT_SELECT = { id: true, userId: true, buzzerAlerts: true, agentCode: true, shopName: true, user: { select: { phone: true } } };

// Admin-assigned agent (Property.assignedAgentId) takes precedence — this is
// how a company-held property, whose `owner` is the admin account itself
// (no AgentProfile of its own), gets a real agent to field enquiries/visits.
// Falls back to the owner's own AgentProfile, unchanged from before, for
// ordinary dealer/owner listings where the lister *is* the agent.
export async function getListingAgent(propertyId: string) {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: {
      assignedAgent: { select: AGENT_SELECT },
      owner: { select: { agentProfile: { select: AGENT_SELECT } } },
    },
  });
  if (!property) return null;
  return property.assignedAgent ?? property.owner.agentProfile ?? null;
}

// Shared by ringProperty and the enquiry-form notification — both represent
// a buyer acting on interest in a specific property, so both reach the
// resolved agent the same two ways: a push to their Pronesto app, and a
// WhatsApp text as a redundant channel (push delivery isn't guaranteed).
export async function notifyPropertyAgent(
  agent: { userId: string; user: { phone: string | null } },
  notification: { title: string; body: string },
  data: Record<string, string>
) {
  await sendPushToUser(agent.userId, notification, data);
  if (agent.user.phone) await sendWhatsAppText(agent.user.phone, notification.body);
}

export async function getRingsUsedToday(buyerId: string, propertyId: string) {
  const since = new Date(Date.now() - RING_WINDOW_MS);
  return prisma.propertyRingLog.count({ where: { buyerId, propertyId, createdAt: { gte: since } } });
}

export async function getRingsRemainingToday(buyerId: string, propertyId: string) {
  const used = await getRingsUsedToday(buyerId, propertyId);
  return Math.max(0, MAX_RINGS_PER_DAY - used);
}

export async function ringProperty(buyerId: string, propertyId: string) {
  const saved = await prisma.savedProperty.findUnique({
    where: { userId_propertyId: { userId: buyerId, propertyId } },
  });
  if (!saved) throw new PropertyRingError("notSaved");

  const agent = await getListingAgent(propertyId);
  if (!agent) throw new PropertyRingError("noChannelPartner");
  if (isQuietHours()) throw new PropertyRingError("quietHours");
  if (await buzzElsewhere(buyerId, "")) throw new PropertyRingError("hasPartner");

  const usedToday = await getRingsUsedToday(buyerId, propertyId);
  if (usedToday >= MAX_RINGS_PER_DAY) throw new PropertyRingError("dailyLimitReached");

  const [buyer, property] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: buyerId }, select: { name: true, phone: true } }),
    prisma.property.findUniqueOrThrow({ where: { id: propertyId }, select: { title: true } }),
  ]);

  await prisma.propertyRingLog.create({ data: { buyerId, propertyId } });

  const payload = { propertyId, propertyTitle: property.title, buyerName: buyer.name };
  if (agent.buzzerAlerts) emitToAgent(agent.id, "property-ring", payload);
  await notifyPropertyAgent(
    agent,
    { title: "Buyer is ringing you", body: `${buyer.name} wants to talk about "${property.title}".` },
    {
      type: "property-ring",
      propertyId,
      propertyTitle: property.title,
      buyerName: buyer.name,
      buyerPhone: buyer.phone ?? "",
    }
  );

  return { ringsRemaining: MAX_RINGS_PER_DAY - usedToday - 1 };
}
