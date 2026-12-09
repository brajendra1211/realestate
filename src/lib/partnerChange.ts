import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notify";
import { sendPushToUser } from "@/lib/push";
import { emitToAgent } from "@/lib/socket";
import { restartSearch, ownerAsk, ListingRequestError } from "@/lib/listingRequest";
import { restartDispatchWithoutAgent, dispatchSummary, DispatchServiceError } from "@/lib/dispatch";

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

export class PartnerChangeError extends Error {}

function reasonLabel(code: unknown) {
  const label = typeof code === "string" ? PARTNER_CHANGE_REASONS[code] : undefined;
  if (!label) throw new PartnerChangeError("Please choose a reason.");
  return label;
}

async function tellPartner(agentId: string, kind: string, summary: string, reason: string) {
  const agent = await prisma.agentProfile.findUnique({ where: { id: agentId }, include: { user: { select: { id: true, phone: true, email: true } } } });
  if (!agent) return;
  const text = `The customer asked for another partner for ${summary || "their request"}. Reason: ${reason}. It is no longer assigned to you.`;
  emitToAgent(agentId, "partner:changed", { kind, summary, reason });
  await sendPushToUser(agent.user.id, { title: "Customer changed partner", body: `${summary ? `${summary}: ` : ""}${reason}` }, { type: "partner-changed" }).catch(() => {});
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
  await tellPartner(agentId, "OWNER", summary, reason);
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
  await tellPartner(agentId, "BUYER", summary, reason);
}

/** What the partner sees on their home screen: recent changes with the reason. */
export async function recentPartnerChanges(agentId: string) {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const rows = await prisma.partnerChange.findMany({ where: { agentId, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 20 });
  return rows.map((r) => ({ id: r.id, kind: r.kind, customerName: r.customerName, summary: r.summary, reason: r.reason, createdAt: r.createdAt.toISOString() }));
}
