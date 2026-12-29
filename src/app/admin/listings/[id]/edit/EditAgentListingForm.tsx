"use client";

import MoneyInput from "@/components/MoneyInput";
import { useState } from "react";
import { ListingTypeFields, typeFieldInitialValues } from "@/components/listing/ListingTypeFields";
import { updateAgentListingAction, deleteAgentListingAction } from "../../actions";
import { PlaceInput } from "@/components/forms/PlaceInput";

const PROPERTY_TYPES = ["APARTMENT", "PENTHOUSE", "DUPLEX", "VILLA", "INDEPENDENT_HOUSE", "PLOT", "COMMERCIAL", "OFFICE", "SHOP", "WAREHOUSE", "BUILDER_FLOOR", "FARM_HOUSE", "LAND", "COMMERCIAL_PLOT", "CAFE_RESTAURANT", "PG", "BUSINESS_SETUP"];

const input = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";
const label = "text-sm font-medium text-slate-700";

export type EditableListing = {
  id: string;
  title: string;
  description: string;
  exactAddress: string;
  price: number;
  listingType: "SALE" | "RENT";
  propertyType: string;
  approvalStatus: string;
  isDelisted: boolean;
  statusNote: string | null;
  amenities: string | null;
  videoUrl: string | null;
  saved: Record<string, unknown>;
};

export function EditAgentListingForm({ listing }: { listing: EditableListing }) {
  const [propertyType, setPropertyType] = useState(listing.propertyType);
  const [listingType, setListingType] = useState<"SALE" | "RENT">(listing.listingType);

  return (
    <div className="space-y-6">
      <form action={updateAgentListingAction} className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
        <input type="hidden" name="id" value={listing.id} />

        <div className="sm:col-span-2">
          <label className={label}>Title</label>
          <input name="title" required defaultValue={listing.title} className={input} />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Description</label>
          <textarea name="description" required rows={4} defaultValue={listing.description} className={input} />
        </div>

        <div>
          <label className={label}>Sale / Rent</label>
          <select name="listingType" value={listingType} onChange={(e) => setListingType(e.target.value as "SALE" | "RENT")} className={input}>
            <option value="SALE">Sale</option>
            <option value="RENT">Rent</option>
          </select>
        </div>
        <div>
          <label className={label}>Property type</label>
          <select name="propertyType" value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className={input}>
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label}>{listingType === "RENT" ? "Rent (₹ / month)" : "Price (₹)"}</label>
          <MoneyInput name="price" type="number" min={1} required defaultValue={listing.price} className={input} />
        </div>
        <div>
          <label className={label}>Exact address</label>
          <PlaceInput name="exactAddress" whole required defaultValue={listing.exactAddress} className={input} />
        </div>

        {/* Only the fields the chosen property type needs */}
        <ListingTypeFields type={propertyType} listingType={listingType} initial={typeFieldInitialValues(listing.saved)} />

        <div className="sm:col-span-2">
          <label className={label}>Amenities (comma separated)</label>
          <input name="amenitiesText" defaultValue={listing.amenities ?? ""} className={input} />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Video link(s)</label>
          <input name="videoUrl" defaultValue={listing.videoUrl ?? ""} className={input} />
        </div>

        <div>
          <label className={label}>Approval</label>
          <select name="approvalStatus" defaultValue={listing.approvalStatus} className={input}>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
          <input type="checkbox" name="isDelisted" defaultChecked={listing.isDelisted} className="h-4 w-4 rounded border-slate-300" />
          Delisted (hidden from the public)
        </label>
        <div className="sm:col-span-2">
          <label className={label}>Reason, when rejected or delisted (the partner and the owner see it)</label>
          <input name="statusNote" defaultValue={listing.statusNote ?? ""} className={input} />
        </div>

        <div className="sm:col-span-2">
          <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700">
            Save changes
          </button>
        </div>
      </form>

      <form
        action={deleteAgentListingAction}
        onSubmit={(e) => {
          if (!window.confirm("Delete this listing permanently? Its photos, saves and visit records go with it. This cannot be undone.")) e.preventDefault();
        }}
        className="rounded-2xl border border-red-200 bg-red-50/50 p-5"
      >
        <input type="hidden" name="id" value={listing.id} />
        <p className="text-sm text-red-800">Deleting removes this listing for good. To just hide it, tick “Delisted” above instead.</p>
        <button type="submit" className="mt-3 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700">
          Delete listing
        </button>
      </form>
    </div>
  );
}
