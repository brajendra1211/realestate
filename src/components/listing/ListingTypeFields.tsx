"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COMMERCIAL_SUBTYPES,
  FACING,
  PG_GENDER,
  PG_SHARING,
  fieldLabel,
  gajOfSqft,
  showsGaj,
  acreOfBigha,
  bighaOfAcre,
  sqftOfGaj,
  specFor,
  type ExtraField,
  type Option,
  type StdField,
} from "@/lib/propertyTypeSpec";

export type TypeFieldValues = Record<string, string>;

const NUMBER_STD: StdField[] = ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "maintenanceCharges", "securityDeposit"];
const BOOL_STD: StdField[] = ["bachelorFriendly", "foodIncluded"];
const PLACEHOLDER: Partial<Record<StdField, string>> = {
  bedrooms: "e.g. 3",
  bathrooms: "e.g. 2",
  areaSqft: "e.g. 1450",
  carpetAreaSqft: "e.g. 1180",
  floorNumber: "e.g. 7",
  totalFloors: "e.g. 24",
  maintenanceCharges: "e.g. 3500",
  securityDeposit: "e.g. 50000",
  societyName: "e.g. Godrej Woods",
};

const inputClass = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";

/**
 * The type-specific part of every listing form. It asks only for what the chosen property type needs (see
 * src/lib/propertyTypeSpec.ts): bedrooms and floor for a flat, sharing and meals for a PG, plot dimensions for a
 * plot, clear height and loading docks for a warehouse.
 *
 * Works with both kinds of forms: it renders hidden inputs (std fields by their own name, extras as "td_<key>") for
 * forms that submit FormData, and calls onChange(values) for forms that keep their own state and submit JSON.
 */
export function ListingTypeFields({
  type,
  initial,
  onChange,
  furnishingDefault,
  listingType = "RENT",
}: {
  type: string;
  initial?: TypeFieldValues;
  onChange?: (values: TypeFieldValues) => void;
  furnishingDefault?: string;
  /** For a sale the deposit becomes a booking token and "bachelors allowed" is not asked. */
  listingType?: "SALE" | "RENT";
}) {
  const [values, setValues] = useState<TypeFieldValues>(initial ?? {});
  const subtype = values.commercialSubtype || (type === "COMMERCIAL" ? "OFFICE" : "");
  const spec = useMemo(() => specFor(type, subtype), [type, subtype]);
  const lastType = useRef(type);

  // A different property type starts from a clean slate: nothing typed for a flat leaks into a plot.
  useEffect(() => {
    if (lastType.current === type) return;
    lastType.current = type;
    setValues(type === "COMMERCIAL" ? { commercialSubtype: "OFFICE" } : {});
  }, [type]);

  const visible: TypeFieldValues = useMemo(() => {
    const out: TypeFieldValues = {};
    for (const f of spec.fields) if (values[f] !== undefined && values[f] !== "") out[f] = values[f];
    for (const e of spec.extras) {
      const k = `td_${e.key}`;
      if (values[k] !== undefined && values[k] !== "") out[k] = values[k];
    }
    if (type === "COMMERCIAL" && !out.commercialSubtype) out.commercialSubtype = "OFFICE";
    return out;
  }, [values, spec, type]);

  useEffect(() => {
    onChange?.(visible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function set(key: string, value: string) {
    setValues((prev) => {
      const next = { ...prev };
      if (value === "") delete next[key];
      else next[key] = value;
      return next;
    });
  }

  function renderStd(field: StdField) {
    if (field === "bachelorFriendly" && listingType === "SALE") return null;
    const label = field === "securityDeposit" && listingType === "SALE" ? "Booking token (₹)" : fieldLabel(spec, field);
    // Where gaj is offered, either unit will do.
    const required = spec.required?.includes(field) && !(field === "areaSqft" && spec.extras.some((e) => e.key === "areaGaj"));
    const star = required ? <span className="text-red-500"> *</span> : null;

    if (BOOL_STD.includes(field)) {
      const checked = (values[field] ?? (field === "bachelorFriendly" ? "on" : "")) === "on";
      return (
        <label key={field} className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={checked} onChange={(e) => set(field, e.target.checked ? "on" : "off")} />
          {field === "foodIncluded" ? "3-time meals included (breakfast, lunch & dinner)" : label}
        </label>
      );
    }

    let options: Option[] | null = null;
    if (field === "furnishing") options = spec.furnishingOptions ?? null;
    if (field === "facingDirection") options = FACING;
    if (field === "pgGender") options = PG_GENDER;
    if (field === "pgSharing") options = PG_SHARING;
    if (field === "commercialSubtype") options = COMMERCIAL_SUBTYPES;
    if (field === "bedrooms") options = [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: n === 6 ? "6+ BHK" : `${n} BHK` }));

    if (options) {
      const fallback = field === "furnishing" ? furnishingDefault ?? options[Math.min(1, options.length - 1)].value : field === "commercialSubtype" ? "OFFICE" : field === "pgGender" ? "UNISEX" : field === "pgSharing" ? "DOUBLE" : "";
      let current = values[field] ?? fallback;
      if (field === "bedrooms" && current) current = String(Math.min(6, Math.max(1, Number(current) || 1))); // a saved 8 shows as 6+
      return (
        <div key={field}>
          <label className="text-sm font-medium text-slate-700">
            {label}
            {star}
          </label>
          <select className={inputClass} value={current} onChange={(e) => set(field, e.target.value)}>
            {field === "facingDirection" && <option value="">Not sure</option>}
            {field === "bedrooms" && <option value="">{required ? "Select…" : "Not applicable"}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (field === "areaSqft" && showsGaj(type)) {
      // A calculator: typing in either box fills the other. A listing saved with gaj only starts from that.
      const sqft = values.areaSqft ?? sqftOfGaj(values.td_areaGaj ?? "");
      const must = spec.required?.includes(field);
      return (
        <div key={field}>
          <label className="text-sm font-medium text-slate-700">
            {label}
            {must ? <span className="text-red-500"> *</span> : null}
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <input type="number" min={0} required={must} aria-label="Square feet" placeholder="Sq ft" className={inputClass} value={sqft}
                onChange={(e) => { set("areaSqft", e.target.value); set("td_areaGaj", gajOfSqft(e.target.value)); }} />
              <span className="text-xs text-slate-500">Sq ft</span>
            </div>
            <span className="pb-4 text-lg font-bold text-slate-500">=</span>
            <div className="flex-1">
              <input type="number" min={0} step="any" aria-label="Gaj" placeholder="Gaj" className={inputClass} value={values.td_areaGaj ?? gajOfSqft(sqft)}
                onChange={(e) => { set("td_areaGaj", e.target.value); set("areaSqft", sqftOfGaj(e.target.value)); }} />
              <span className="text-xs text-slate-500">Gaj</span>
            </div>
          </div>
        </div>
      );
    }

    const isNumber = NUMBER_STD.includes(field);
    return (
      <div key={field}>
        <label className="text-sm font-medium text-slate-700">
          {label}
          {star}
        </label>
        <input
          type={isNumber ? "number" : "text"}
          min={isNumber ? 0 : undefined}
          required={required}
          placeholder={PLACEHOLDER[field]}
          className={inputClass}
          value={values[field] ?? ""}
          onChange={(e) => set(field, e.target.value)}
        />
      </div>
    );
  }

  function renderExtra(e: ExtraField) {
    const key = `td_${e.key}`;
    if (e.kind === "bool") {
      return (
        <label key={key} className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={values[key] === "on"} onChange={(ev) => set(key, ev.target.checked ? "on" : "")} />
          {e.label}
        </label>
      );
    }
    if (e.kind === "select") {
      return (
        <div key={key}>
          <label className="text-sm font-medium text-slate-700">{e.label}</label>
          <select className={inputClass} value={values[key] ?? ""} onChange={(ev) => set(key, ev.target.value)}>
            <option value="">Select…</option>
            {e.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      );
    }
    return (
      <div key={key}>
        <label className="text-sm font-medium text-slate-700">
          {e.label}
          {e.unit ? <span className="text-slate-400"> ({e.unit})</span> : null}
        </label>
        <input
          type={e.kind === "number" ? "number" : "text"}
          min={e.kind === "number" ? 0 : undefined}
          placeholder={e.placeholder}
          className={inputClass}
          value={values[key] ?? ""}
          onChange={(ev) => set(key, ev.target.value)}
        />
      </div>
    );
  }

  const boolExtras = spec.extras.filter((e) => e.kind === "bool");
  const isLand = type === "LAND";
  const otherExtras = spec.extras.filter((e) => e.kind !== "bool" && !(e.key === "areaGaj" && showsGaj(type)) && !(isLand && e.key.startsWith("land")));

  return (
    <>
      {/* Values for forms that submit FormData */}
      {Object.entries(visible).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {/* A checkbox that is unchecked must still tell the server "off" for the default-on fields. */}
      {spec.fields.includes("bachelorFriendly") && listingType === "RENT" && values.bachelorFriendly === undefined && <input type="hidden" name="bachelorFriendly" value="on" />}

      {spec.fields.map(renderStd)}

      {spec.extras.length > 0 && (
        <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-sm font-semibold text-slate-800">More about this {spec.label.toLowerCase()}</p>
          {isLand && (
            <div className="mt-3">
              <label className="text-sm font-medium text-slate-700">Land area</label>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <input type="number" min={0} step="any" aria-label="Bigha" placeholder="Bigha" className={inputClass} value={values.td_landBigha ?? bighaOfAcre(values.td_landAcre ?? "")}
                    onChange={(e) => { set("td_landBigha", e.target.value); set("td_landAcre", acreOfBigha(e.target.value)); }} />
                  <span className="text-xs text-slate-500">Bigha</span>
                </div>
                <span className="pb-4 text-lg font-bold text-slate-500">=</span>
                <div className="flex-1">
                  <input type="number" min={0} step="any" aria-label="Acre" placeholder="Acre" className={inputClass} value={values.td_landAcre ?? acreOfBigha(values.td_landBigha ?? "")}
                    onChange={(e) => { set("td_landAcre", e.target.value); set("td_landBigha", bighaOfAcre(e.target.value)); }} />
                  <span className="text-xs text-slate-500">Acre</span>
                </div>
              </div>
            </div>
          )}
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">{otherExtras.map(renderExtra)}</div>
          {boolExtras.length > 0 && <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">{boolExtras.map(renderExtra)}</div>}
        </div>
      )}
    </>
  );
}

/** Starting values for the fields when a saved listing is opened for editing. */
export function typeFieldInitialValues(saved: Record<string, unknown> | null | undefined): TypeFieldValues {
  const out: TypeFieldValues = {};
  if (!saved) return out;
  for (const f of ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "pgGender", "pgSharing", "commercialSubtype"]) {
    const v = saved[f];
    if (v !== null && v !== undefined && v !== "") out[f] = String(v);
  }
  if (saved.foodIncluded === true) out.foodIncluded = "on";
  if (saved.bachelorFriendly === false) out.bachelorFriendly = "off";
  const details = saved.typeDetails;
  if (details && typeof details === "object") {
    for (const [k, v] of Object.entries(details as Record<string, unknown>)) {
      if (v === true) out[`td_${k}`] = "on";
      else if (v === false) continue;
      else if (v !== null && v !== undefined && v !== "") out[`td_${k}`] = String(v);
    }
  }
  return out;
}

const NUMERIC_STD = ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "maintenanceCharges", "securityDeposit"];

/** For forms that submit JSON: splits the field values into the standard columns and the type-specific extras. */
export function typeValuesToPayload(values: TypeFieldValues) {
  const out: {
    bedrooms: number | null;
    bathrooms: number | null;
    areaSqft: number | null;
    carpetAreaSqft: number | null;
    floorNumber: number | null;
    totalFloors: number | null;
    maintenanceCharges: number | null;
    securityDeposit: number | null;
    furnishing: string | null;
    facingDirection: string | null;
    societyName: string | null;
    pgGender: string | null;
    pgSharing: string | null;
    commercialSubtype: string | null;
    foodIncluded: boolean;
    bachelorFriendly: boolean;
    typeDetails: Record<string, string> | null;
  } = {
    bedrooms: null, bathrooms: null, areaSqft: null, carpetAreaSqft: null, floorNumber: null, totalFloors: null,
    maintenanceCharges: null, securityDeposit: null, furnishing: null, facingDirection: null, societyName: null,
    pgGender: null, pgSharing: null, commercialSubtype: null, foodIncluded: values.foodIncluded === "on",
    bachelorFriendly: values.bachelorFriendly !== "off", typeDetails: null,
  };
  const target = out as unknown as Record<string, unknown>;
  for (const f of NUMERIC_STD) target[f] = values[f] !== undefined && values[f] !== "" ? Number(values[f]) : null;
  for (const f of ["furnishing", "facingDirection", "societyName", "pgGender", "pgSharing", "commercialSubtype"]) target[f] = values[f]?.trim() || null;
  const extras: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) if (k.startsWith("td_")) extras[k.slice(3)] = v;
  out.typeDetails = Object.keys(extras).length > 0 ? extras : null;
  return out;
}
