"use client";

import { useRef, useState, type ReactNode } from "react";
import { Copy, MessageCircle } from "lucide-react";

const LINES = 10; // More would not fit in a WhatsApp link; the page itself shows them all.

/** The partner's list. Ticked listings (the "share" boxes in it) go to a customer as one WhatsApp message or link. */
export function ShareSelected({ children }: { children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  const [copied, setCopied] = useState(false);

  const ticked = () => [...(list.current?.querySelectorAll<HTMLInputElement>("input[name=share]:checked") ?? [])];
  const link = (boxes: HTMLInputElement[]) => `${boxes[0].dataset.base}${boxes.map((b) => b.value).join(",")}`;

  function whatsapp() {
    const boxes = ticked();
    if (!boxes.length) return setCount(0);
    const lines = boxes.slice(0, LINES).map((b, i) => `${i + 1}. ${b.dataset.line}`);
    if (boxes.length > LINES) lines.push(`and ${boxes.length - LINES} more`);
    const text = `Hello, please have a look at ${boxes.length === 1 ? "this property" : "these properties"}:\n\n${lines.join("\n")}\n\nPhotos and details: ${link(boxes)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  async function copy() {
    const boxes = ticked();
    if (!boxes.length) return setCount(0);
    try {
      await navigator.clipboard.writeText(link(boxes));
    } catch {
      window.prompt("Copy this link", link(boxes));
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const button = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold";
  return (
    <>
      <p className="mt-4 text-sm text-slate-600">Tick one or more live properties to send them to a customer.</p>
      <div ref={list} onChange={() => setCount(ticked().length)} className="mt-3 space-y-3">
        {children}
      </div>
      {count > 0 && (
        <div className="sticky bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg md:bottom-4">
          <div className="flex w-full items-center justify-between sm:mr-auto sm:w-auto">
            <p aria-live="polite" className="px-1 text-sm font-bold text-slate-900">{count} selected</p>
            <button
              type="button"
              onClick={() => {
                ticked().forEach((b) => (b.checked = false));
                setCount(0);
              }}
              className={`${button} text-slate-600 hover:bg-slate-100`}
            >
              Clear
            </button>
          </div>
          <button type="button" onClick={whatsapp} className={`${button} bg-emerald-600 text-white hover:bg-emerald-700 max-sm:flex-1`}>
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </button>
          <button type="button" onClick={copy} className={`${button} bg-blue-600 text-white hover:bg-blue-700 max-sm:flex-1`}>
            <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      )}
    </>
  );
}
