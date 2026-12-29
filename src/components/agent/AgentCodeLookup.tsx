"use client";

import { useState } from "react";
import Link from "next/link";

type AgentLookupResult = {
  id: string;
  agentCode: string;
  name: string;
  shopName: string | null;
  city: string | null;
  verified: boolean;
  primeStatus: boolean;
  ratingAvg: number;
};

export function AgentCodeLookup() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentLookupResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`/api/agent/lookup?code=${encodeURIComponent(code.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Channel Partner not found");
      }
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to find channel partner");
    } finally {
      setLoading(false);
    }
  }

  function handleCopyCode(codeToCopy: string) {
    navigator.clipboard.writeText(codeToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            🔍 Channel Partner Directory
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enter a partner&apos;s code to see who they are and their properties. Their number opens with a property, from Buyer leads.
          </p>
        </div>
      </div>

      <form onSubmit={handleSearch} className="mt-4 flex gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Enter Channel Partner Code (e.g. AGT-1024)"
          className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono font-medium uppercase tracking-wide focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? (
            <span>Searching...</span>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
              </svg>
              Find Channel Partner
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50/50 via-white to-indigo-50/30 p-4 transition-all animate-fadeIn">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyCode(result.agentCode)}
                  title="Click to copy code"
                  className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-mono font-bold text-blue-700 border border-blue-200 shadow-xs hover:border-blue-400 active:scale-95 transition"
                >
                  <span>{result.agentCode}</span>
                  <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3 text-slate-400 group-hover:text-blue-600">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </button>
                {copied && <span className="text-[11px] font-semibold text-emerald-600">Copied!</span>}
                {result.verified && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Verified Agent
                  </span>
                )}
                {result.primeStatus && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    ★ Prime
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">{result.name}</h3>
              <p className="text-xs text-slate-500">
                {result.shopName ? `${result.shopName} · ` : ""}
                {result.city || "India"}
              </p>
            </div>

            <Link
              href={`/shop/${result.agentCode}?for=all`}
              className="inline-flex items-center rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 active:scale-95"
            >
              See their properties
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
