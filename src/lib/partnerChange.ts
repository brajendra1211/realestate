import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { emitToAgent } from "@/lib/socket";
import { restartSearch, ownerAsk, ListingRequestError } from "@/lib/listingRequest";
import { restartDispatchWithoutAgent, dispatchSummary, DispatchServiceError } from "@/lib/dispatch";
import { closeBuyerBuzzes, partnerOfBuyer } from "@/lib/buyerInterest";

/** Why a customer wants another partner. The app shows the same list; the label is what the partner sees. */
export const PARTNER_CHANGE_REASONS: Record<string, string> = {
  NOT_PICKING_CALLS: "Partner is not picking up my calls",
  NOT_COMING: "Partner did not come to visit",
  TOO_LATE: "Partner is taking too long",
  BAD_BEHAVIOUR: "Partner's behaviour was not good",
  EXTRA_MONEY: "Partner asked for extra money",
  NOT_INTERESTED: "Partner is not interested in my request",
  OTHER: "Other reason",
};

/** The ones offered to a buyer who changes the partner of every property (the app shows the same four). */
export const BUYER_CHANGE_REASONS = ["NOT_PICKING_CALLS", "NOT_COMING", "BAD_BEHAVIOUR", "OTHER"];

export class PartnerChangeError extends Error {}

function reasonLabel(code: unknown) {
  const label = typeof code === "string" ? PARTNER_CHANGE_REASONS[code] : undefined;
  if (!label) throw new PartnerChangeError("Please choose a reason.");
  return label;
}

async function tellPartner(agentId: string, kind: string, customer: string, summary: string, reason: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentId }, include: { user: { select: { id: true, phone: true, email: true } } } });
  if (!agent) return;
  const text = `${customer} asked for another partner for ${summary || "their request"}. Reason: ${reason}. They are no longer assigned to you.`;
  emitToAgent(agentId, "partner:changed", { kind, summary, reason });
  await sendPushToUser(agent.user.id, { title: `${customer} changed partner`, body: `${summary ? `${summary}: ` : ""}${reason}` }, { type: "partner-changed" }).catch(() => {});
  await notifyUser(agent.user, text, "Customer changed partner").catch(() => {});
}

/** The owner asks for another partner after one accepted (before the property is verified). */
export async function changeOwnerPartner(requestId: string, userId: string, reasonCode: unknown) {
  const reason = reasonLabel(reasonCode);
  const request = await prisma.listingRequest.findFirst({ where: { id: requestId, userId } });
  if (!request) throw new PartnerChangeError("Request not found.");
  const agentId = request.acceptedByAgentId;
  if (!agentId || (request.status !== "ACCEPTED" && request.status !== "LINK_SENT")) {
    throw new PartnerChangeError("There is no partner to change right now.");
  }
  const summary = [request.purpose === "SELL" ? "Sell" : "Rent out", ownerAsk(request) || [request.locality, request.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  await prisma.partnerChange.create({ data: { kind: "OWNER", requestId, agentId, customerName: request.ownerName, summary, reason } });
  try {
    await restartSearch(requestId, agentId);
  } catch (error) {
    throw error instanceof ListingRequestError ? new PartnerChangeError(error.message) : error;
  }
  await tellPartner(agentId, "OWNER", request.ownerName, summary, reason);
}

/** The buyer asks for another partner after one accepted their buzzer request. */
export async function changeBuyerPartner(dispatchRequestId: string, buyerId: string, reasonCode: unknown) {
  const reason = reasonLabel(reasonCode);
  const dispatch = await prisma.dispatchRequest.findFirst({
    where: { id: dispatchRequestId, buyerId },
    include: { buyer: { select: { name: true } } },
  });
  const agentId = dispatch?.acceptedByAgentId;
  if (!dispatch || !agentId || dispatch.status !== "MATCHED") throw new PartnerChangeError("There is no partner to change right now.");
  const summary = dispatchSummary(dispatch);
  try {
    await restartDispatchWithoutAgent(dispatchRequestId, buyerId, agentId);
  } catch (error) {
    throw error instanceof DispatchServiceError ? new PartnerChangeError("There is no partner to change right now.") : error;
  }
  await prisma.partnerChange.create({ data: { kind: "BUYER", requestId: dispatchRequestId, agentId, customerName: dispatch.buyer.name, summary, reason } });
  await tellPartner(agentId, "BUYER", dispatch.buyer.name, summary, reason);
}

/** The buyer wants another partner than the one who helps them with every property. They can ring the buzzer again after this. */
export async function changePropertyPartner(buyerId: string, reasonCode: unknown) {
  const reason = reasonLabel(reasonCode);
  const now = await partnerOfBuyer(buyerId);
  if (!now?.partner) throw new PartnerChangeError("There is no partner to change right now.");
  await leavePartner(buyerId, now.partner.agentId, now.waitingFor, reason);
}

async function leavePartner(buyerId: string, agentId: string, property: string, reason: string, at = new Date()) {
  const { name } = await prisma.user.findUniqueOrThrow({ where: { id: buyerId }, select: { name: true } });
  const summary = property.slice(0, 255);
  await prisma.partnerChange.create({ data: { kind: "PROPERTY", requestId: buyerId, agentId, customerName: name, summary, reason, createdAt: at } });
  await closeBuyerBuzzes(buyerId, `Buyer changed partner. Reason: ${reason}`);
  await tellPartner(agentId, "PROPERTY", name, summary, reason);
}

/** A buyer paid on this partner's QR code: they are this partner's buyer from then on. `before` is who they had until then. */
export async function buyerPaidOnQr(buyerId: string, agentId: string, before: Awaited<ReturnType<typeof partnerOfBuyer>>, paidAt: Date) {
  const old = before?.partner;
  if (old?.agentId === agentId) return;
  // The change comes just before the payment, so the payment counts as what happened after it.
  if (old) await leavePartner(buyerId, old.agentId, before.waitingFor, "Paid on another partner's QR code", new Date(paidAt.getTime() - 1));
  else await closeBuyerBuzzes(buyerId, "Buyer paid on a partner's QR code");
}

/** What the partner sees on their home screen: changes with the reason. The next day they are gone by themselves. */
export async function recentPartnerChanges(agentId: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await prisma.partnerChange.findMany({ where: { agentId, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 20 });
  return rows.map((r) => ({ id: r.id, kind: r.kind, customerName: r.customerName, summary: r.summary, reason: r.reason, createdAt: r.createdAt.toISOString() }));
}
