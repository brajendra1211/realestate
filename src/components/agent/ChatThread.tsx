"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { getSocket } from "@/lib/socketClient";
import { sendChatMessageAction } from "@/app/agent/broadcast/actions";

type ChatMessage = {
  id: string;
  fromAgentId: string;
  message: string;
  createdAt: string | Date;
};

export function ChatThread({
  broadcastId,
  myAgentId,
  otherAgentId,
  initialMessages,
}: {
  broadcastId: string;
  myAgentId: string;
  otherAgentId: string;
  initialMessages: ChatMessage[];
}) {
  const [live, setLive] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, startSending] = useTransition();
  // The page brings the saved messages again after every send; the socket adds the ones that arrive in between.
  const messages = [...initialMessages, ...live.filter((l) => !initialMessages.some((m) => m.id === l.id))];
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const socket = getSocket();
    const join = () => socket.emit("join", { chatBroadcastId: broadcastId, chatAgentAId: myAgentId, chatAgentBId: otherAgentId });
    join();
    // A server restart drops the room: join again after every reconnect.
    socket.on("connect", join);

    function onMessage(payload: ChatMessage & { broadcastId: string; toAgentId: string }) {
      // The same tab may have visited another chat before; its room is still joined.
      if (payload.broadcastId !== broadcastId || ![payload.fromAgentId, payload.toAgentId].includes(otherAgentId)) return;
      setLive((prev) => (prev.some((m) => m.id === payload.id) ? prev : [...prev, payload]));
    }
    socket.on("chat:message", onMessage);
    return () => {
      socket.off("connect", join);
      socket.off("chat:message", onMessage);
    };
  }, [broadcastId, myAgentId, otherAgentId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    startSending(async () => {
      const problem = await sendChatMessageAction(broadcastId, otherAgentId, text).catch(() => "Not sent. Check your internet and try again.");
      setError(problem);
      if (!problem) setText("");
    });
  }

  return (
    <div className="flex h-[60vh] flex-col rounded-2xl border border-slate-200 bg-white">
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <p className="text-center text-sm text-slate-400">No messages yet — say hello.</p>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.fromAgentId === myAgentId ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
                  message.fromAgentId === myAgentId
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-800"
                }`}
              >
                {message.message}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
      {error && <p role="alert" className="px-4 pb-2 text-xs text-red-600">{error}</p>}
      <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-200 p-3">
        <input
          type="text"
          aria-label="Message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          required
          placeholder="Type a message…"
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
