"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";

type ChatProperty = {
  slug: string;
  title: string;
  price: number;
  listingType: "SALE" | "RENT";
  bedrooms: number | null;
  city: string;
  locality: string | null;
  imageUrl: string | null;
  href: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  properties?: ChatProperty[];
  whatsappLink?: string | null;
};

const GREETING: ChatMessage = {
  role: "assistant",
  content: "Hi! I'm Guddy AI 👋 Ask me anything about how this site works, or tell me what property you're looking for — e.g. \"2BHK in Noida for rent\".",
};

// Chrome/Edge expose this under a vendor-prefixed name; not available at all
// on Firefox/Safari, so the mic button simply doesn't render there.
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function PropertyResultCard({ property }: { property: ChatProperty }) {
  return (
    <Link
      href={property.href}
      className="flex gap-2.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm transition hover:border-brand-300 hover:shadow-md"
    >
      <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {property.imageUrl ? (
          // Chat-widget thumbnail only — not worth Next/Image's overhead here.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={property.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-800">{property.title}</p>
        <p className="text-xs text-slate-500">
          {property.bedrooms ? `${property.bedrooms} BHK · ` : ""}
          {property.locality ?? property.city}
        </p>
        <p className="text-xs font-bold text-brand-700">{formatPrice(property.price, property.listingType)}</p>
      </div>
    </Link>
  );
}

export function GuddyChatbot({ siteName, quickReplies = [] }: { siteName: string; quickReplies?: string[] }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);

  // Phone-OTP identity for THIS chat only — never a real site login. See
  // src/lib/chatIdentity.ts. chatToken is resent with every /api/chatbot
  // call so get_my_account can be scoped to a real, OTP-proven account.
  const [chatToken, setChatToken] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [showVerify, setShowVerify] = useState(false);
  const [verifyStage, setVerifyStage] = useState<"phone" | "code">("phone");
  const [verifyPhone, setVerifyPhone] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Feature detection only — must run post-mount (not during the lazy
  // useState initializer) since SSR has no `window` and hydration requires
  // the first client render to match the server's output exactly.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVoiceSupported(getSpeechRecognition() !== null);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  async function sendMessage(e?: React.FormEvent, overrideText?: string) {
    e?.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setInput("");
    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // The greeting is client-only decoration, not something the model
        // said — excluding it keeps the message list a true back-and-forth.
        body: JSON.stringify({
          messages: next.filter((m) => m !== GREETING).map((m) => ({ role: m.role, content: m.content })),
          chatToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          res.status === 429
            ? "Too many messages — please wait a few minutes and try again."
            : "Guddy AI is temporarily unavailable. Please try again shortly."
        );
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply, properties: data.properties, whatsappLink: data.whatsappLink },
      ]);
      setShowVerify(Boolean(data.needsVerification) && !chatToken);
    } catch {
      setError("Couldn't reach Guddy AI. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  function toggleVoiceInput() {
    const SpeechRecognitionCtor = getSpeechRecognition();
    if (!SpeechRecognitionCtor) return;

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  async function submitVerifyPhone(e: React.FormEvent) {
    e.preventDefault();
    if (verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/chatbot/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "request", phone: verifyPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error ?? "Couldn't send the code. Please try again.");
        return;
      }
      setVerifyStage("code");
    } catch {
      setVerifyError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function submitVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/chatbot/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "confirm", phone: verifyPhone, code: verifyCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error ?? "Incorrect or expired code.");
        return;
      }
      setChatToken(data.token);
      setVerifiedName(data.name ?? null);
      setShowVerify(false);
      setVerifyStage("phone");
      setVerifyPhone("");
      setVerifyCode("");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `✓ Verified${data.name ? ` as ${data.name}` : ""}! Ab aap apna account, listing, wallet, ya KYC ke baare me pooch sakte hain.`,
        },
      ]);
    } catch {
      setVerifyError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <>
      {open && (
        <div className="fixed bottom-40 left-4 z-50 flex h-[32rem] w-[23rem] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl md:bottom-24 md:left-5">
          <div className="flex items-center justify-between bg-brand-700 px-4 py-3 text-white">
            <div>
              <p className="font-display text-sm font-semibold">Guddy AI</p>
              <p className="text-xs text-white/80">
                {verifiedName ? `✓ Verified as ${verifiedName}` : `Ask about ${siteName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="rounded-full p-1 text-white/90 hover:bg-white/10"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-5 w-5">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">
            {messages.map((m, i) => (
              <div key={i} className="space-y-2">
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "ml-auto bg-brand-700 text-white"
                      : "bg-white text-slate-700 shadow-sm"
                  }`}
                >
                  {m.content}
                </div>
                {m.properties && m.properties.length > 0 && (
                  <div className="space-y-1.5">
                    {m.properties.map((p) => (
                      <PropertyResultCard key={p.slug} property={p} />
                    ))}
                  </div>
                )}
                {m.whatsappLink && (
                  <a
                    href={m.whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-fit items-center gap-1.5 rounded-full bg-green-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-600"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                      <path d="M12.04 2c-5.52 0-10 4.48-10 10 0 1.77.46 3.45 1.28 4.93L2 22l5.24-1.28A9.96 9.96 0 0012.04 22c5.52 0 10-4.48 10-10s-4.48-10-10-10zm0 18.2c-1.57 0-3.06-.42-4.35-1.16l-.31-.18-3.11.76.77-3.03-.2-.32a8.18 8.18 0 01-1.24-4.27c0-4.54 3.7-8.24 8.24-8.24s8.24 3.7 8.24 8.24-3.7 8.2-8.24 8.2zm4.5-6.16c-.25-.12-1.45-.72-1.67-.8-.22-.08-.39-.12-.55.12-.16.25-.63.8-.78.96-.14.16-.29.18-.53.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.48-1.39-1.73-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.16.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.42-.55-.42-.14-.01-.31-.01-.47-.01a.9.9 0 00-.65.31c-.22.25-.86.84-.86 2.04 0 1.2.88 2.37 1 2.53.12.16 1.73 2.65 4.2 3.71.59.25 1.04.4 1.4.52.59.19 1.12.16 1.55.1.47-.07 1.45-.59 1.65-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.47-.28z" />
                    </svg>
                    Continue on WhatsApp
                  </a>
                )}
              </div>
            ))}
            {messages.length === 1 && quickReplies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {quickReplies.map((label) => (
                  <button
                    key={label}
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage(undefined, label)}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-700 transition hover:bg-brand-50 disabled:opacity-50"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {showVerify && !chatToken && (
              <div className="w-fit max-w-[90%] space-y-2 rounded-2xl border border-brand-200 bg-white p-3 shadow-sm">
                <p className="text-xs font-semibold text-slate-700">Apna registered number verify karein</p>
                {verifyStage === "phone" ? (
                  <form onSubmit={submitVerifyPhone} className="flex items-center gap-1.5">
                    <input
                      type="tel"
                      value={verifyPhone}
                      onChange={(e) => setVerifyPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      disabled={verifying}
                      className="w-40 rounded-full border border-slate-200 px-3 py-1.5 text-xs focus:border-brand-500 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={verifying || !verifyPhone.trim()}
                      className="rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:opacity-50"
                    >
                      Send OTP
                    </button>
                  </form>
                ) : (
                  <form onSubmit={submitVerifyCode} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter OTP"
                      disabled={verifying}
                      className="w-32 rounded-full border border-slate-200 px-3 py-1.5 text-xs focus:border-brand-500 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={verifying || !verifyCode.trim()}
                      className="rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:opacity-50"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyStage("phone");
                        setVerifyError(null);
                      }}
                      className="text-xs font-medium text-slate-400 hover:text-slate-600"
                    >
                      Change
                    </button>
                  </form>
                )}
                {verifyError && <p className="text-xs text-red-600">{verifyError}</p>}
              </div>
            )}
            {sending && (
              <div className="w-fit rounded-2xl bg-white px-3 py-2 text-sm text-slate-400 shadow-sm">
                Guddy is typing…
              </div>
            )}
            {error && (
              <div className="w-fit rounded-2xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
            )}
          </div>

          <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-slate-200 p-2.5">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "Listening…" : "Ask Guddy AI…"}
              disabled={sending}
              className="flex-1 rounded-full border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none disabled:opacity-60"
            />
            {voiceSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={sending}
                aria-label={listening ? "Stop voice input" : "Speak your question"}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition disabled:opacity-50 ${
                  listening ? "animate-pulse bg-red-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                  <path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3z" />
                  <path d="M17 11a1 1 0 10-2 0 3 3 0 01-6 0 1 1 0 10-2 0 5 5 0 004 4.9V18H9a1 1 0 100 2h6a1 1 0 100-2h-2v-2.1a5 5 0 004-4.9z" />
                </svg>
              </button>
            )}
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white transition hover:bg-brand-800 disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                <path d="M3.4 20.6l17.8-8.6-17.8-8.6L3 9.4l12 2.6-12 2.6z" />
              </svg>
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close Guddy AI chat" : "Chat with Guddy AI"}
        className="fixed bottom-24 left-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg transition hover:scale-105 hover:bg-brand-800 md:bottom-5 md:left-5"
      >
        {open ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-6 w-6">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-7 w-7">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v3" />
            <circle cx="12" cy="6" r="1.2" fill="currentColor" stroke="none" />
            <rect x="4" y="9" width="16" height="11" rx="4" />
            <path strokeLinecap="round" d="M8 14.5h.01M16 14.5h.01" strokeWidth={2.4} />
            <path strokeLinecap="round" d="M9.5 17.5c.9.6 1.9.9 2.5.9s1.6-.3 2.5-.9" />
            <path strokeLinecap="round" d="M1.5 13v3M22.5 13v3" />
          </svg>
        )}
      </button>
    </>
  );
}
