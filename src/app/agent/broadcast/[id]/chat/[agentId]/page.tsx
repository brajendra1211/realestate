import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { getAgentByUserId } from "@/lib/agent";
import { chatPair, getChatThread, BroadcastServiceError } from "@/lib/broadcast";
import { TXN } from "@/lib/b2b";
import { prisma } from "@/lib/prisma";
import { ChatThread } from "@/components/agent/ChatThread";
import { DealLifecycleCard } from "@/components/agent/DealLifecycleCard";

export default async function BroadcastChatPage({
  params,
}: {
  params: Promise<{ id: string; agentId: string }>;
}) {
  const { id: broadcastId, agentId: otherAgentId } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  const agent = await getAgentByUserId(session.user.id);
  if (!agent) redirect("/register/agent");
  // Same rule as the rest of B2B: a chat you could open but not write in only confuses.
  if (agent.status !== "APPROVED" || !agent.primeStatus) redirect("/agent/dashboard");

  const broadcast = await chatPair(broadcastId, agent.id, otherAgentId).catch((e) => {
    if (e instanceof BroadcastServiceError) notFound();
    throw e;
  });

  const otherAgent = await prisma.agentProfile.findUnique({
    where: { id: otherAgentId },
    select: { agentCode: true, user: { select: { name: true } } },
  });
  if (!otherAgent) notFound();

  const [messages, deal] = await Promise.all([
    getChatThread(broadcastId, agent.id, otherAgentId),
    prisma.deal.findFirst({
      where: {
        broadcastId,
        status: { not: "CANCELLED" },
        OR: [
          { buyerAgentId: agent.id, sellerAgentId: otherAgentId },
          { buyerAgentId: otherAgentId, sellerAgentId: agent.id },
        ],
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:px-6">
      <a href="/agent/broadcast" className="text-sm text-blue-600 hover:underline">
        ← Back to broadcasts
      </a>
      <h1 className="mt-2 text-xl font-bold text-slate-900">
        Chat with {otherAgent.agentCode} ({otherAgent.user.name})
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        {TXN[broadcast.txnType].label}: {broadcast.flatSize}
        {broadcast.society ? `, ${broadcast.society}` : ""}
      </p>

      <div className="mt-4">
        <DealLifecycleCard
          deal={deal}
          broadcastId={broadcastId}
          otherAgentId={otherAgentId}
        />
      </div>

      <div className="mt-2">
        <ChatThread
          broadcastId={broadcastId}
          myAgentId={agent.id}
          otherAgentId={otherAgentId}
          initialMessages={messages}
        />
      </div>
    </div>
  );
}
