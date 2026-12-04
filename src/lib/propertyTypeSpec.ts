/**
 * What a listing form must ask for, per property type — the single source of truth.
 *
 * An apartment needs bedrooms, floor and society; a PG needs gender, sharing and meals; a plot needs its
 * dimensions and road width; a warehouse needs clear height and loading docks. Every form (website, admin,
 * partner, owner, customer "Gold", and the mobile app, which mirrors this file in
 * mobile/lib/core/utils/property_type_spec.dart) renders only the fields listed here, and the server
 * (createAgentListing and friends) drops anything that does not belong to the chosen type.
 *
 * The standard fields map to real columns; the extras are stored in the `typeDetails` JSON column.
 */

export type PropertyTypeKey =
  | "APARTMENT"
  | "PENTHOUSE"
  | "DUPLEX"
  | "VILLA"
  | "INDEPENDENT_HOUSE"
  | "PG"
  | "PLOT"
  | "COMMERCIAL"
  | "OFFICE"
  | "SHOP"
  | "WAREHOUSE";

/** Fields that are real columns on Property / AgentListing. */
export type StdField =
  | "bedrooms"
  | "bathrooms"
  | "areaSqft"
  | "carpetAreaSqft"
  | "floorNumber"
  | "totalFloors"
  | "furnishing"
  | "facingDirection"
  | "societyName"
  | "maintenanceCharges"
  | "securityDeposit"
  | "bachelorFriendly"
  | "pgGender"
  | "pgSharing"
  | "foodIncluded"
  | "commercialSubtype";

export type Option = { value: string; label: string };

export type ExtraField = {
  key: string;
  label: string;
  kind: "number" | "text" | "select" | "bool";
  options?: Option[];
  unit?: string;
  placeholder?: string;
};

export type TypeSpec = {
  type: PropertyTypeKey;
  label: string;
  /** Standard fields to show, in order. */
  fields: StdField[];
  /** Type-specific wording for a standard field (for example "Plot area (sqft)"). */
  labels?: Partial<Record<StdField, string>>;
  /** Standard fields that must be filled in. */
  required?: StdField[];
  furnishingOptions?: Option[];
  extras: ExtraField[];
  /** Amenities that make sense for this type (matched against the amenity names; null = everything). */
  amenityPattern: RegExp | null;
  /** Show the "Study room / Servant room" checkboxes (homes only). */
  otherRooms: boolean;
};

const FURNISHED_HOME: Option[] = [
  { value: "FURNISHED", label: "Fully furnished" },
  { value: "SEMI_FURNISHED", label: "Semi-furnished" },
  { value: "UNFURNISHED", label: "Unfurnished" },
];
const FURNISHED_COMMERCIAL: Option[] = [
  { value: "FURNISHED", label: "Fully fitted & furnished (plug & play)" },
  { value: "WARM_SHELL", label: "Warm shell" },
  { value: "BARE_SHELL", label: "Bare shell" },
];
export const PG_GENDER: Option[] = [
  { value: "MALE", label: "Boys only" },
  { value: "FEMALE", label: "Girls only" },
  { value: "UNISEX", label: "Co-living / unisex" },
];
export const PG_SHARING: Option[] = [
  { value: "SINGLE", label: "Single private room" },
  { value: "DOUBLE", label: "Double sharing (2 beds)" },
  { value: "TRIPLE", label: "Triple sharing (3 beds)" },
  { value: "FOUR_PLUS", label: "4+ multi-sharing" },
];
export const COMMERCIAL_SUBTYPES: Option[] = [
  { value: "OFFICE", label: "Office space (IT / corporate / co-working)" },
  { value: "SHOP", label: "Retail shop / showroom" },
  { value: "WAREHOUSE", label: "Warehouse / godown / logistics hub" },
];

const yesNo = (key: string, label: string): ExtraField => ({ key, label, kind: "bool" });
const num = (key: string, label: string, unit?: string, placeholder?: string): ExtraField => ({ key, label, kind: "number", unit, placeholder });
const sel = (key: string, label: string, options: Option[]): ExtraField => ({ key, label, kind: "select", options });

const PROPERTY_AGE = sel("propertyAge", "Age of property", [
  { value: "NEW", label: "New / under 1 year" },
  { value: "1_5", label: "1 – 5 years" },
  { value: "5_10", label: "5 – 10 years" },
  { value: "10_PLUS", label: "10+ years" },
]);
const POWER_BACKUP = sel("powerBackup", "Power backup", [
  { value: "NONE", label: "None" },
  { value: "PARTIAL", label: "Partial (lights & fans)" },
  { value: "FULL", label: "Full" },
]);
const PARKING = num("parkingSpaces", "Parking spaces", undefined, "e.g. 1");

const HOME_AMENITIES = null; // homes can use the whole list
const PG_AMENITIES = /wi-?fi|internet|laundry|washing|power|backup|cctv|security|housekeeping|lift|ac\b|air|geyser|water|tv|fridge|refrigerator|parking|common|dining|kitchen/i;
const COMMERCIAL_AMENITIES = /lift|power|backup|cctv|security|parking|fire|cafeteria|canteen|ac\b|air|water|washroom|reception|wi-?fi|internet|generator|conference|visitor/i;
const PLOT_AMENITIES = /water|electric|drain|sewer|gated|security|park|street|road|garden|club|cctv|fenc|boundary/i;

export const TYPE_SPECS: Record<PropertyTypeKey, TypeSpec> = {
  APARTMENT: {
    type: "APARTMENT",
    label: "Flat / apartment",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", societyName: "Society / tower name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [num("balconies", "Balconies", undefined, "e.g. 2"), PARKING, PROPERTY_AGE, yesNo("liftAvailable", "Lift available"), POWER_BACKUP],
    amenityPattern: HOME_AMENITIES,
    otherRooms: true,
  },
  PENTHOUSE: {
    type: "PENTHOUSE",
    label: "Penthouse",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", societyName: "Society / tower name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [yesNo("privateTerrace", "Private terrace"), num("terraceAreaSqft", "Terrace area", "sqft"), num("balconies", "Balconies"), PARKING, PROPERTY_AGE, yesNo("liftAvailable", "Lift available")],
    amenityPattern: HOME_AMENITIES,
    otherRooms: true,
  },
  DUPLEX: {
    type: "DUPLEX",
    label: "Duplex",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", floorNumber: "Starting floor", societyName: "Society / tower name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [num("balconies", "Balconies"), PARKING, PROPERTY_AGE, yesNo("liftAvailable", "Lift available")],
    amenityPattern: HOME_AMENITIES,
    otherRooms: true,
  },
  VILLA: {
    type: "VILLA",
    label: "Villa",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Built-up area (sqft)", totalFloors: "Floors in the villa", societyName: "Community / project name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [num("plotAreaSqft", "Plot area", "sqft"), yesNo("privateGarden", "Private garden / lawn"), yesNo("swimmingPool", "Private swimming pool"), PARKING, yesNo("servantQuarter", "Servant quarter"), yesNo("gatedCommunity", "In a gated community"), PROPERTY_AGE, POWER_BACKUP],
    amenityPattern: HOME_AMENITIES,
    otherRooms: true,
  },
  INDEPENDENT_HOUSE: {
    type: "INDEPENDENT_HOUSE",
    label: "Independent house / builder floor",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Built-up area (sqft)", floorNumber: "Floor you are renting (ground = 0)", totalFloors: "Floors in the building" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [num("plotAreaSqft", "Plot area", "sqft"), PARKING, PROPERTY_AGE, yesNo("separateEntrance", "Separate entrance"), sel("waterSupply", "Water supply", [{ value: "MUNICIPAL", label: "Municipal" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }])],
    amenityPattern: HOME_AMENITIES,
    otherRooms: true,
  },
  PG: {
    type: "PG",
    label: "PG / co-living",
    fields: ["pgGender", "pgSharing", "foodIncluded", "furnishing", "floorNumber", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { floorNumber: "Floor", societyName: "PG / hostel name", maintenanceCharges: "Maintenance / utility charges (₹ / month)" },
    required: ["pgGender", "pgSharing"],
    furnishingOptions: FURNISHED_HOME,
    extras: [num("totalBeds", "Total beds in the PG", undefined, "e.g. 24"), sel("roomType", "Rooms", [{ value: "AC", label: "AC" }, { value: "NON_AC", label: "Non-AC" }, { value: "BOTH", label: "Both available" }]), yesNo("attachedWashroom", "Attached washroom"), num("noticePeriodDays", "Notice period", "days"), { key: "gateClosingTime", label: "Gate closing time", kind: "text", placeholder: "e.g. 11:00 PM" }, yesNo("visitorsAllowed", "Visitors allowed"), yesNo("laundry", "Laundry service"), yesNo("housekeeping", "Daily housekeeping")],
    amenityPattern: PG_AMENITIES,
    otherRooms: false,
  },
  PLOT: {
    type: "PLOT",
    label: "Plot / land",
    fields: ["areaSqft", "facingDirection", "societyName", "securityDeposit"],
    labels: { areaSqft: "Plot area (sqft)", societyName: "Layout / project name" },
    required: ["areaSqft"],
    extras: [sel("plotType", "Plot type", [{ value: "RESIDENTIAL", label: "Residential" }, { value: "COMMERCIAL", label: "Commercial" }, { value: "AGRICULTURAL", label: "Agricultural" }, { value: "INDUSTRIAL", label: "Industrial" }]), num("plotLengthFt", "Length", "ft"), num("plotWidthFt", "Width", "ft"), num("roadWidthFt", "Width of the road in front", "ft"), yesNo("cornerPlot", "Corner plot"), yesNo("boundaryWall", "Boundary wall / fencing"), yesNo("gatedLayout", "In a gated layout"), sel("ownershipType", "Ownership", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LEASEHOLD", label: "Leasehold" }, { value: "SOCIETY", label: "Society allotted" }])],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  OFFICE: {
    type: "OFFICE",
    label: "Office space",
    fields: ["areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Built-up area (sqft)", societyName: "Business park / tower name" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [num("seats", "Workstations / seats"), num("cabins", "Cabins"), num("meetingRooms", "Meeting rooms"), num("washrooms", "Washrooms"), PARKING, POWER_BACKUP, yesNo("cafeteria", "Pantry / cafeteria")],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  SHOP: {
    type: "SHOP",
    label: "Shop / showroom",
    fields: ["areaSqft", "carpetAreaSqft", "floorNumber", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Shop area (sqft)", floorNumber: "Floor (ground = 0)", societyName: "Market / mall / complex name" },
    required: ["areaSqft"],
    extras: [num("frontageFt", "Frontage (width on the road)", "ft"), yesNo("mainRoadFacing", "Main-road facing"), yesNo("washroom", "Washroom inside"), PARKING, { key: "suitableFor", label: "Suitable for", kind: "text", placeholder: "e.g. showroom, clinic, restaurant" }, yesNo("mezzanine", "Mezzanine / extra floor")],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  WAREHOUSE: {
    type: "WAREHOUSE",
    label: "Warehouse / godown",
    fields: ["areaSqft", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Covered area (sqft)", societyName: "Industrial park / estate name" },
    required: ["areaSqft"],
    extras: [num("clearHeightFt", "Clear height", "ft"), num("loadingDocks", "Loading docks"), num("powerLoadKw", "Power load", "kW"), sel("flooring", "Flooring / structure", [{ value: "RCC", label: "RCC" }, { value: "PEB", label: "PEB shed" }, { value: "INDUSTRIAL", label: "Industrial flooring" }]), sel("truckAccess", "Vehicle access", [{ value: "SMALL", label: "Small vehicles" }, { value: "TRUCK", label: "Trucks" }, { value: "CONTAINER", label: "40 ft container" }]), yesNo("officeSpace", "Office space inside"), yesNo("fireSafety", "Fire-safety system")],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  // "Commercial" in the partner form is a category with a sub-type: the sub-type decides the rest (see specFor).
  COMMERCIAL: {
    type: "COMMERCIAL",
    label: "Commercial",
    fields: ["commercialSubtype", "areaSqft", "carpetAreaSqft", "floorNumber", "furnishing", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Built-up area (sqft)" },
    required: ["commercialSubtype", "areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
};

export const ALL_STD_FIELDS: StdField[] = [
  "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection",
  "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly", "pgGender", "pgSharing", "foodIncluded", "commercialSubtype",
];

export function isPropertyType(value: unknown): value is PropertyTypeKey {
  return typeof value === "string" && value in TYPE_SPECS;
}

/**
 * The spec to use for a type. "Commercial" with a sub-type (office / shop / warehouse) takes that sub-type's
 * extras, so the form asks for seats and cabins for an office but loading docks for a warehouse.
 */
export function specFor(type: string | null | undefined, commercialSubtype?: string | null): TypeSpec {
  const key: PropertyTypeKey = isPropertyType(type) ? type : "APARTMENT";
  const base = TYPE_SPECS[key];
  if (key !== "COMMERCIAL") return base;
  const sub = isPropertyType(commercialSubtype) && commercialSubtype !== "COMMERCIAL" ? TYPE_SPECS[commercialSubtype] : TYPE_SPECS.OFFICE;
  return {
    ...base,
    fields: ["commercialSubtype", ...sub.fields.filter((f) => f !== "commercialSubtype")],
    labels: { ...sub.labels },
    furnishingOptions: sub.furnishingOptions,
    extras: sub.extras,
    required: ["commercialSubtype", ...(sub.required ?? [])],
  };
}

export function fieldLabel(spec: TypeSpec, field: StdField): string {
  const defaults: Record<StdField, string> = {
    bedrooms: "Bedrooms (BHK)",
    bathrooms: "Bathrooms",
    areaSqft: "Area (sqft)",
    carpetAreaSqft: "Carpet area (sqft)",
    floorNumber: "Floor number",
    totalFloors: "Total floors",
    furnishing: "Furnishing",
    facingDirection: "Facing direction",
    societyName: "Society / project name",
    maintenanceCharges: "Maintenance (₹ / month)",
    securityDeposit: "Security deposit (₹)",
    bachelorFriendly: "Bachelors allowed",
    pgGender: "PG for",
    pgSharing: "Sharing type",
    foodIncluded: "Meals included",
    commercialSubtype: "Commercial type",
  };
  return spec.labels?.[field] ?? defaults[field];
}

export function showsField(spec: TypeSpec, field: StdField): boolean {
  return spec.fields.includes(field);
}

/** Filters the amenity list to the ones that make sense for the type (falls back to all when nothing matches). */
export function amenitiesForType<T extends { name: string }>(spec: TypeSpec, all: T[]): T[] {
  if (!spec.amenityPattern) return all;
  const matched = all.filter((a) => spec.amenityPattern!.test(a.name));
  return matched.length > 0 ? matched : all;
}

/** Cleans the type-specific extras: only the keys this type defines, with numbers, yes/no and options validated. */
export function cleanTypeDetails(spec: TypeSpec, raw: unknown): Record<string, string | number | boolean> | null {
  if (!raw || typeof raw !== "object") return null;
  const src = raw as Record<string, unknown>;
  const out: Record<string, string | number | boolean> = {};
  for (const f of spec.extras) {
    const v = src[f.key];
    if (v === undefined || v === null || v === "") continue;
    if (f.kind === "number") {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) out[f.key] = n;
    } else if (f.kind === "bool") {
      if (v === true || v === "true" || v === "on" || v === "yes") out[f.key] = true;
      else if (v === false || v === "false" || v === "off" || v === "no") out[f.key] = false;
    } else if (f.kind === "select") {
      if (f.options?.some((o) => o.value === v)) out[f.key] = String(v);
    } else {
      const t = String(v).trim().slice(0, 120);
      if (t) out[f.key] = t;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

type StdValues = {
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqft?: number | null;
  carpetAreaSqft?: number | null;
  floorNumber?: number | null;
  totalFloors?: number | null;
  furnishing?: string | null;
  facingDirection?: string | null;
  societyName?: string | null;
  maintenanceCharges?: number | null;
  securityDeposit?: number | null;
  bachelorFriendly?: boolean;
  pgGender?: string | null;
  pgSharing?: string | null;
  foodIncluded?: boolean;
  commercialSubtype?: string | null;
  typeDetails?: unknown;
};

/**
 * Server-side guard used wherever a listing is saved: fields that do not belong to the chosen type are cleared
 * (a plot never keeps bedrooms, a PG never keeps a society name) and the extras are validated.
 */
export function normalizeForType<T extends StdValues>(type: string, input: T): T & { typeDetails: Record<string, string | number | boolean> | null } {
  const spec = specFor(type, input.commercialSubtype);
  const out: Record<string, unknown> = { ...input };
  for (const f of ALL_STD_FIELDS) {
    if (spec.fields.includes(f)) continue;
    out[f] = f === "foodIncluded" ? false : f === "bachelorFriendly" ? true : null;
  }
  out.typeDetails = cleanTypeDetails(spec, input.typeDetails);
  return out as T & { typeDetails: Record<string, string | number | boolean> | null };
}

/** A readable list of the type-specific details for the listing page. */
export function describeTypeDetails(type: string, details: unknown, commercialSubtype?: string | null): { label: string; value: string }[] {
  const spec = specFor(type, commercialSubtype);
  const clean = cleanTypeDetails(spec, details);
  if (!clean) return [];
  const rows: { label: string; value: string }[] = [];
  for (const f of spec.extras) {
    const v = clean[f.key];
    if (v === undefined) continue;
    let value: string;
    if (f.kind === "bool") value = v ? "Yes" : "No";
    else if (f.kind === "select") value = f.options?.find((o) => o.value === v)?.label ?? String(v);
    else value = f.unit ? `${v} ${f.unit}` : String(v);
    rows.push({ label: f.label, value });
  }
  return rows;
}

/** Reads the extras out of a submitted form: inputs named "td_<key>" (checkboxes arrive as "on"). */
export function typeDetailsFromFormData(formData: FormData): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (!name.startsWith("td_") || typeof value !== "string") continue;
    out[name.slice(3)] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Reads the standard fields (and the extras) from a JSON body sent by the mobile app. Unknown or empty values become null. */
export function stdFieldsFromJson(body: Record<string, unknown>) {
  const n = (v: unknown): number | null => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const s = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
  const flag = (v: unknown, fallback: boolean): boolean => (v === undefined || v === null ? fallback : v === true || v === "true" || v === "on");
  return {
    bedrooms: n(body.bedrooms),
    bathrooms: n(body.bathrooms),
    areaSqft: n(body.areaSqft),
    carpetAreaSqft: n(body.carpetAreaSqft),
    floorNumber: n(body.floorNumber),
    totalFloors: n(body.totalFloors),
    furnishing: s(body.furnishing),
    facingDirection: s(body.facingDirection),
    societyName: s(body.societyName),
    maintenanceCharges: n(body.maintenanceCharges),
    securityDeposit: n(body.securityDeposit),
    bachelorFriendly: flag(body.bachelorFriendly, true),
    pgGender: s(body.pgGender),
    pgSharing: s(body.pgSharing),
    foodIncluded: flag(body.foodIncluded, false),
    commercialSubtype: s(body.commercialSubtype),
    typeDetails: body.typeDetails && typeof body.typeDetails === "object" ? body.typeDetails : null,
  };
}

export const FACING: Option[] = [
  { value: "EAST", label: "East" },
  { value: "WEST", label: "West" },
  { value: "NORTH", label: "North" },
  { value: "SOUTH", label: "South" },
  { value: "NORTH_EAST", label: "North-East" },
  { value: "NORTH_WEST", label: "North-West" },
  { value: "SOUTH_EAST", label: "South-East" },
  { value: "SOUTH_WEST", label: "South-West" },
];

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * Every detail worth showing for a saved listing, already labelled and formatted for its property type
 * (a plot lists its dimensions and road width, a PG its sharing and meals, ...). The website and the mobile app
 * show these rows as they are.
 */
export function buildSpecRows(type: string, row: StdValues & Record<string, unknown>): { label: string; value: string }[] {
  const spec = specFor(type, row.commercialSubtype);
  const rows: { label: string; value: string }[] = [];
  const optionLabel = (options: Option[] | undefined, v: unknown) => options?.find((o) => o.value === v)?.label ?? String(v);

  for (const f of spec.fields) {
    const v = (row as Record<string, unknown>)[f];
    if (v === null || v === undefined || v === "") continue;
    const label = fieldLabel(spec, f).replace(/\s*\(.*?\)\s*$/, "");
    let value: string;
    switch (f) {
      case "areaSqft":
      case "carpetAreaSqft":
        value = `${v} sqft`;
        break;
      case "maintenanceCharges":
        value = `${money(Number(v))} / month`;
        break;
      case "securityDeposit":
        value = money(Number(v));
        break;
      case "furnishing":
        value = optionLabel(spec.furnishingOptions ?? FURNISHED_HOME, v);
        break;
      case "facingDirection":
        value = optionLabel(FACING, v);
        break;
      case "pgGender":
        value = optionLabel(PG_GENDER, v);
        break;
      case "pgSharing":
        value = optionLabel(PG_SHARING, v);
        break;
      case "commercialSubtype":
        value = optionLabel(COMMERCIAL_SUBTYPES, v);
        break;
      case "foodIncluded":
        if (v !== true) continue;
        value = "3 meals a day included";
        break;
      case "bachelorFriendly":
        value = v === false ? "No" : "Yes";
        break;
      default:
        value = String(v);
    }
    rows.push({ label, value });
  }
  rows.push(...describeTypeDetails(type, row.typeDetails, row.commercialSubtype));
  return rows;
}
