"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** A property's code; a click copies it. Draws nothing without a code. Keep it outside a card's link. */
export function PropertyCode({ code, className = "" }: { code: string | null | undefined; className?: string }) {
  const [copied, setCopied] = useState(false);
  if (!code) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code!);
    } catch {
      return; // The browser refused: the code stays on screen, ready to select by hand.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy property code"
      aria-label={`Copy property code ${code}`}
      className={`inline-flex max-w-full cursor-pointer select-text items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-brand-800 transition hover:bg-brand-100 ${className}`}
    >
      <span className="truncate">{code}</span>
      {copied ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
      <span role="status" className={copied ? "font-sans text-emerald-700" : "sr-only"}>
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
