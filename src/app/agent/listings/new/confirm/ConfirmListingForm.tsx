"use client";

import { useActionState, useEffect, useState } from "react";
import { submitAgentListing, submitSelfListing, type SubmitAgentListingState } from "./actions";
import { PROPERTY_TYPE_LABELS } from "@/lib/format";
import { AgentListingImagesField } from "@/components/agent/AgentListingImagesField";
import { amenityIcon } from "@/lib/amenityIcons";
import { amenitiesForType, specFor } from "@/lib/propertyTypeSpec";
import { ListingTypeFields } from "@/components/listing/ListingTypeFields";

const initialState: SubmitAgentListingState = {};

const PROPERTY_TYPES = ["APARTMENT", "PENTHOUSE", "DUPLEX", "VILLA", "INDEPENDENT_HOUSE", "PLOT", "COMMERCIAL", "OFFICE"];

// Pronesto.in launched as a rent-only, flats-only listing site — see
// PropertyForm.tsx for the same gate applied to the main listing form.
const IS_PRONESTO = process.env.NEXT_PUBLIC_SITE_URL?.includes("pronesto.in") ?? false;

// Shown as their own "Other rooms" checkboxes, same convention as
// PropertyForm.tsx — still submitted under the shared "amenities" field.
const OTHER_ROOMS = ["Study Room", "Servant Room"];

const ERROR_MESSAGES: Record<string, string> = {
  validation: "Please fill in the title, description, exact address, and a valid price.",
  noLocation: "Location could not be determined — go back and search again.",
  notPrime: "Activate your Prime plan before listing properties.",
};

type Candidate = {
  id: string;
  masterId: string;
  locality: string | null;
  city: string;
  distanceKm: number;
};

// Forced hard navigation via window.location instead of relying on the
// Server Action's built-in redirect() — see src/app/login/LoginForm.tsx.
export function ConfirmListingForm({
  city,
  locality,
  address,
  latitude,
  longitude,
  candidates,
  amenityOptions,
  mode,
  plans = [],
}: {
  city: string;
  locality?: string;
  address?: string;
  latitude: number;
  longitude: number;
  candidates: Candidate[];
  amenityOptions: { id: string; name: string }[];
  /** "self": the partner's own Sell / Rent Out listing (any type), paid by plan before it goes live. */
  mode?: "self";
  plans?: { id: "BASIC" | "GOLD"; name: string; price: number; days: number; note: string }[];
}) {
  const self = mode === "self";
  const [state, formAction, pending] = useActionState(self ? submitSelfListing : submitAgentListing, initialState);
  const [listingType, setListingType] = useState<"SALE" | "RENT">("SALE");
  const [plan, setPlan] = useState<"BASIC" | "GOLD">("BASIC");
  const typeChoices = Object.entries(PROPERTY_TYPE_LABELS).filter(([v]) => v !== "COMMERCIAL" && (v !== "PG" || listingType === "RENT"));
  const [videoUrls, setVideoUrls] = useState<string[]>([""]);
  const [propertyType, setPropertyType] = useState<string>("APARTMENT");
  const spec = specFor(propertyType);
  const generalAmenityOptions = amenitiesForType(
    spec,
    amenityOptions.filter((a) => !OTHER_ROOMS.some((room) => room.toLowerCase() === a.name.toLowerCase()))
  );

  function addVideoField() {
    setVideoUrls((prev) => [...prev, ""]);
  }

  function removeVideoField(index: number) {
    setVideoUrls((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [""];
    });
  }

  function updateVideoUrl(index: number, value: string) {
    setVideoUrls((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }

  useEffect(() => {
    if (state.redirectTo) window.location.href = state.redirectTo;
  }, [state]);

  return (
    <form action={formAction} className="mt-6 space-y-5">
      <input type="hidden" name="city" value={city} />
      <input type="hidden" name="locality" value={locality ?? ""} />
      <input type="hidden" name="latitude" value={String(latitude)} />
      <input type="hidden" name="longitude" value={String(longitude)} />

      {state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERROR_MESSAGES[state.error] ?? state.error}
        </p>
      )}

      {candidates.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">
            {candidates.length} existing {candidates.length === 1 ? "property" : "properties"} found
            within 200m
          </p>
          <div className="mt-2 space-y-2">
            {candidates.map((candidate) => (
              <label key={candidate.id} className="flex items-center gap-2 text-sm text-amber-900">
                <input type="radio" name="masterPropertyId" value={candidate.id} />
                <span className="font-mono">{candidate.masterId}</span>
                <span className="text-amber-700">
                  · {candidate.locality ?? candidate.city} · {Math.round(candidate.distanceKm * 1000)}m
                  away
                </span>
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm text-amber-900">
              <input type="radio" name="masterPropertyId" value="" defaultChecked />
              <span>None of these — this is a different property</span>
            </label>
          </div>
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-slate-700">
          Exact address <span className="font-normal text-slate-400">(hidden from customers until unlocked)</span>
        </label>
        <textarea
          name="exactAddress"
          required
          rows={2}
          defaultValue={address}
          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-slate-700">Title</label>
          <input
            type="text"
            name="title"
            required
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-slate-700">Description</label>
          <textarea
            name="description"
            required
            rows={3}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        {self ? (
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">I want to</label>
            <input type="hidden" name="listingType" value={listingType} />
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(["SALE", "RENT"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setListingType(t);
                    if (t === "SALE" && propertyType === "PG") setPropertyType("APARTMENT");
                  }}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${listingType === t ? "border-blue-500 bg-blue-50 text-blue-800" : "border-slate-200 text-slate-600 hover:border-blue-300"}`}
                >
                  {t === "SALE" ? "Sell" : "Rent Out"}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
        <div className="sm:col-span-2 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 flex items-start gap-3">
          <span className="text-xl shrink-0">🛡️</span>
          <div className="text-xs text-blue-900 leading-relaxed">
            <strong className="font-bold text-blue-950">Channel Partner Policy:</strong> Buy listings are exclusively registered &amp; title-verified by Platform Admin. Channel Partners can register all <strong>Rent</strong> properties (Flats, PG / Co-Living, Commercial Offices/Shops/Warehouses, Luxury Villas, and Houses).
          </div>
          </div>

          <div>
          <label className="text-sm font-medium text-slate-700">Listing Type</label>
          <input type="hidden" name="listingType" value="RENT" />
          <div className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 font-semibold">
            <span>For Rent</span>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">Rental Market</span>
          </div>
          </div>
          </>
        )}

        <div>
          <label className="text-sm font-medium text-slate-700">Property Category</label>
          <select
            name="propertyType"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            {self
              ? typeChoices.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))
              : (
                <>
                <option value="APARTMENT">Flat</option>
                <option value="PENTHOUSE">Penthouse</option>
                <option value="DUPLEX">Duplex</option>
                <option value="PG">PG / Co-Living (Boys, Girls, Unisex)</option>
                <option value="COMMERCIAL">Commercial (Office, Shop, Warehouse)</option>
                <option value="VILLA">Luxury Villa</option>
                <option value="INDEPENDENT_HOUSE">Independent House</option>
                <option value="BUILDER_FLOOR">Builder Apartment</option>
                <option value="FARM_HOUSE">Farm House</option>
                <option value="LAND">Land</option>
                <option value="COMMERCIAL_PLOT">Commercial Plot</option>
                <option value="CAFE_RESTAURANT">Cafe / Restaurant</option>
                </>
              )}
          </select>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-700">{self && listingType === "SALE" ? "Expected Price (₹)" : "Monthly Rent (₹)"}</label>
          <input
            type="number"
            name="price"
            required
            min={1}
            placeholder={self && listingType === "SALE" ? "e.g. 7500000" : "e.g. 25000"}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Only the fields this property type needs: bedrooms and floor for a flat, sharing and meals for a PG, ... */}
        <ListingTypeFields type={propertyType} listingType={self ? listingType : "RENT"} />
        {spec.otherRooms && (
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-slate-700">Other rooms</label>
            <div className="mt-2 flex flex-wrap gap-4">
              {OTHER_ROOMS.map((room) => (
                <label key={room} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" name="amenities" value={room} className="h-4 w-4 rounded border-slate-300" />
                  <span aria-hidden="true">{amenityIcon(room)}</span>
                  {room}
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-slate-700">Amenities</label>
          {generalAmenityOptions.length === 0 ? (
            <p className="mt-1 text-xs text-slate-400">
              No amenities set up yet — add some from the admin Amenities page.
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {generalAmenityOptions.map((amenity) => (
                <label key={amenity.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    name="amenities"
                    value={amenity.name}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span aria-hidden="true">{amenityIcon(amenity.name)}</span>
                  {amenity.name}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="sm:col-span-2 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-semibold text-slate-800">Video tour URLs (optional)</label>
              <p className="text-xs text-slate-500">
                Add multiple YouTube (videos, shorts), Vimeo, or video tour links.
              </p>
            </div>
            <button
              type="button"
              onClick={addVideoField}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              + Add another link
            </button>
          </div>

          <div className="space-y-2">
            {videoUrls.map((url, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="url"
                  placeholder={`Video URL #${idx + 1} (e.g. https://youtube.com/...)`}
                  value={url}
                  onChange={(e) => updateVideoUrl(idx, e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {videoUrls.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeVideoField(idx)}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    title="Remove this video link"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>

          <input
            type="hidden"
            name="videoUrl"
            value={videoUrls.map((u) => u.trim()).filter(Boolean).join("\n")}
          />
        </div>
      </div>

      <AgentListingImagesField name="imageUrls" />

      {self && (
        <div>
          <label className="text-sm font-semibold text-slate-800">Payment plan</label>
          <p className="text-xs text-slate-500">The property goes live as soon as this plan is paid. No owner or OTP needed.</p>
          <input type="hidden" name="listingPlan" value={plan} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            {plans.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlan(p.id)}
                className={`rounded-xl border p-3 text-left transition ${plan === p.id ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}
              >
                <span className="block text-sm font-bold text-slate-900">{p.name} · ₹{p.price.toLocaleString("en-IN")}</span>
                <span className="block text-xs text-slate-500">{p.note}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
      >
        {self ? (pending ? "Saving…" : "Save & pay to go live") : pending ? "Publishing…" : "Publish listing"}
      </button>
    </form>
  );
}
