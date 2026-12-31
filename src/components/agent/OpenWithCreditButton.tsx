"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { openWithCreditAction } from "@/app/listings/[slug]/actions";

/** Opens another partner's property with one credit; the page then shows the address and the partner's number. */
export function OpenWithCreditButton({ agentListingId }: { agentListingId: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const open = () =>
    start(async () => {
      try {
        const { error: refused } = await openWithCreditAction(agentListingId);
        setError(refused ?? null);
        if (!refused) router.refresh();
      } catch {
        setError("Could not open it. Please try again.");
      }
    });

  return (
    <div>
      <button
        type="button"
        onClick={open}
        disabled={busy}
        className="h-11 w-full cursor-pointer rounded-xl bg-brand-600 px-4 text-sm font-bold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Opening…" : "Open with 1 credit"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
          {error}{" "}
          {error.includes("Recharge") && (
            <Link href="/agent/brochures" className="underline">
              Recharge now
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
