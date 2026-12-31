"use client";

import { useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socketClient";

type NearbyAlert = {
  kind: "nearby";
  scannedAgentCode: string;
  scannedAgentName: string;
  distanceKm: number | null;
};
type RingAlert = { kind: "ring"; propertyId: string; propertyTitle: string; buyerName: string };
type NoticeAlert = { kind: "notice"; title: string; body: string; href: string };
type Alert = NearbyAlert | RingAlert | NoticeAlert;

// Mounted once in src/app/agent/layout.tsx (every /agent/* page) — joins
// this partner's socket room (same "join" handshake server.js already
// handles for dispatch/broadcast) and rings + banners on a nearby QR scan or
// a buyer's manual "ring" on a saved property. Covers the dashboard-tab-open
// case only; the mobile app covers background/closed via FCM (src/lib/push.ts).
export function ShopScanAlertListener({ agentProfileId }: { agentProfileId: string }) {
  const [alert, setAlert] = useState<Alert | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // A single "brring-brring" (two quick ascending beeps) was easy to miss —
  // it's over in under half a second. This repeats that same two-tone
  // pattern several times, phone-call-style, so it actually has a chance of
  // catching an agent's attention instead of a blink-and-you-miss-it chirp.
  const RING_REPEATS = 6;
  const RING_GAP_SECONDS = 0.8;

  function getAudioCtx() {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = audioCtxRef.current ?? new Ctx();
    audioCtxRef.current = ctx;
    return ctx;
  }

  function scheduleTones(ctx: AudioContext) {
    for (let repeat = 0; repeat < RING_REPEATS; repeat++) {
      const ringStart = ctx.currentTime + repeat * RING_GAP_SECONDS;
      [880, 1175].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        osc.connect(gain);
        gain.connect(ctx.destination);
        const start = ringStart + i * 0.22;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
        osc.start(start);
        osc.stop(start + 0.22);
      });
    }
  }

  function playRing() {
    try {
      const ctx = getAudioCtx();
      // A context created (or left) in "suspended" state — the browser's
      // autoplay policy blocking sound until the page has had some user
      // gesture — schedules tones silently with no error. Resuming first
      // (a no-op if already running) and scheduling only once that settles
      // is what actually makes sound come out, instead of just the banner.
      if (ctx.state === "suspended") {
        ctx.resume().then(() => scheduleTones(ctx)).catch(() => {});
      } else {
        scheduleTones(ctx);
      }
    } catch {
      // Autoplay can be blocked before the first user interaction on the
      // page — the on-screen banner below still shows regardless.
    }
  }

  useEffect(() => {
    const socket = getSocket();

    function join() {
      socket.emit("join", { agentProfileId });
    }
    join();
    // A server restart (every deploy) drops every open socket; the client
    // auto-reconnects with a new socket id but was never told to re-join
    // this agent's room, so emitToAgent finds nobody there until the page
    // is reloaded. Re-joining on every "connect" (which also fires after
    // a reconnect, not just the first connection) keeps room membership
    // alive across that without needing a manual refresh.
    socket.on("connect", join);

    function onNearby(payload: Omit<NearbyAlert, "kind">) {
      setAlert({ kind: "nearby", ...payload });
      playRing();
      if (Notification.permission === "granted") {
        new Notification("Buyer nearby", {
          body: `A buyer just scanned ${payload.scannedAgentName}'s QR code near you.`,
        });
      }
    }

    function onPropertyRing(payload: Omit<RingAlert, "kind">) {
      setAlert({ kind: "ring", ...payload });
      playRing();
      if (Notification.permission === "granted") {
        new Notification("Buyer is ringing you", {
          body: `${payload.buyerName} wants to talk about "${payload.propertyTitle}".`,
        });
      }
    }

    // Another partner's requirement, answer, message or deal: a quiet banner, no ringing.
    function onNotice(payload: Omit<NoticeAlert, "kind">) {
      if (window.location.pathname === payload.href) return; // that chat is already open
      setAlert({ kind: "notice", ...payload });
    }

    socket.on("b2b:notice", onNotice);
    socket.on("shop-scan:nearby", onNearby);
    socket.on("property-ring", onPropertyRing);
    return () => {
      socket.off("connect", join);
      socket.off("b2b:notice", onNotice);
      socket.off("shop-scan:nearby", onNearby);
      socket.off("property-ring", onPropertyRing);
    };
  }, [agentProfileId]);

  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  // Unlock audio on the very first interaction anywhere on the dashboard
  // (a click into a tab, a scroll) rather than waiting for a ring to try
  // and fail — by the time a real alert arrives minutes later, sound is
  // already allowed to play instead of needing a fresh gesture in that
  // exact instant.
  useEffect(() => {
    function unlock() {
      const ctx = getAudioCtx();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    }
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);

  if (!alert) return null;

  const title = alert.kind === "notice" ? alert.title : alert.kind === "nearby" ? "Buyer nearby" : "Buyer is ringing you";
  const body =
    alert.kind === "notice"
      ? alert.body
      : alert.kind === "nearby"
      ? `A buyer just scanned ${alert.scannedAgentName}'s QR code${
          alert.distanceKm !== null ? ` (${Math.round(alert.distanceKm * 1000)}m away)` : ""
        }.`
      : `${alert.buyerName} wants to talk about "${alert.propertyTitle}".`;

  return (
    <div className="fixed right-4 top-4 z-50 w-full max-w-sm animate-in slide-in-from-top-2">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-lg">
        <span className="text-2xl">🔔</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs text-slate-600">{body}</p>
          {alert.kind === "notice" && (
            <a href={alert.href} className="mt-1 inline-block text-xs font-semibold text-blue-700 hover:underline">
              Open
            </a>
          )}
        </div>
        <button
          onClick={() => setAlert(null)}
          className="shrink-0 text-xs font-medium text-slate-400 hover:text-slate-700"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
