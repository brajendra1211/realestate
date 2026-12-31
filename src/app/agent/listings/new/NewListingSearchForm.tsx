"use client";

import { useActionState, useEffect } from "react";
import { PropertyAddress } from "@/components/forms/PropertyAddress";
import { searchMasterProperty, type SearchMasterPropertyState } from "./actions";

const initialState: SearchMasterPropertyState = {};

const ERROR_MESSAGES: Record<string, string> = {
  notPrime: "Activate your plan before listing properties.",
  validation: "City and address are required.",
  geocode: "Could not locate that address on the map. Please refine it and try again.",
};

// Forced hard navigation via window.location instead of relying on the
// Server Action's built-in redirect() — see src/app/login/LoginForm.tsx.
export function NewListingSearchForm() {
  const [state, formAction, pending] = useActionState(searchMasterProperty, initialState);

  useEffect(() => {
    if (state.redirectTo) window.location.href = state.redirectTo;
  }, [state]);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERROR_MESSAGES[state.error] ?? "Something went wrong. Please try again."}
        </p>
      )}
      <PropertyAddress
        labelClass="block text-sm font-medium text-slate-700"
        inputClass="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
      >
        {pending ? "Checking…" : "Check for existing listings"}
      </button>
    </form>
  );
}
