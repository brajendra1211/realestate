"use client";

import { useState, useTransition } from "react";
import MoneyInput from "@/components/MoneyInput";
import { AgentListingImagesField } from "@/components/agent/AgentListingImagesField";
import { ListingTypeFields, typeFieldInitialValues } from "@/components/listing/ListingTypeFields";
import { updateListingAction } from "../../new/confirm/actions";

const input = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";
const label = "text-sm font-medium text-slate-700";

type Listing = {
  id: string;
  title: string;
  description: string;
  exactAddress: string;
  price: number;
  listingType: "SALE" | "RENT";
  propertyType: string;
  amenities: string;
  videoUrl: string;
  images: string[];
  saved: Record<string, unknown>;
};

export function EditListingForm({ listing }: { listing: Listing }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      // Not a form action: React empties those after a refused save, and the typed changes would be lost.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          try {
            const { error: refused } = await updateListingAction(listing.id, form);
            setError(refused ?? null);
            if (!refused) window.location.href = "/agent/listings";
          } catch {
            setError("Could not save the changes. Please try again.");
          }
        });
      }}
      className="mt-6 space-y-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={`${label} sm:col-span-2`}>
          Title
          <input name="title" required defaultValue={listing.title} className={input} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Description
          <textarea name="description" required rows={4} defaultValue={listing.description} className={input} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Full address (hidden from customers until unlocked)
          <textarea name="exactAddress" required rows={2} defaultValue={listing.exactAddress} className={input} />
        </label>
        <div>
          <label htmlFor="price" className={label}>
            {listing.listingType === "RENT" ? "Monthly rent (₹)" : "Price (₹)"}
          </label>
          <MoneyInput id="price" name="price" type="number" min={1} required defaultValue={listing.price} className={input} />
        </div>
        <ListingTypeFields type={listing.propertyType} listingType={listing.listingType} initial={typeFieldInitialValues(listing.saved)} />
        <label className={`${label} sm:col-span-2`}>
          Amenities (comma separated)
          <input name="amenities" defaultValue={listing.amenities} className={input} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Video links (one per line)
          <textarea name="videoUrl" rows={2} defaultValue={listing.videoUrl} className={input} />
        </label>
      </div>

      <AgentListingImagesField initial={listing.images} />

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="w-full cursor-pointer rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
        {busy ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
