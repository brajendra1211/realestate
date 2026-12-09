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
  | "BUILDER_FLOOR"
  | "FARM_HOUSE"
  | "LAND"
  | "COMMERCIAL_PLOT"
  | "CAFE_RESTAURANT"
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
const FURNISHED_LUXURY: Option[] = [...FURNISHED_HOME, { value: "LUXURY", label: "Designer / luxury interior" }];
const FURNISHED_COMMERCIAL: Option[] = [
  { value: "FURNISHED", label: "Fully fitted & furnished (plug & play)" },
  { value: "SEMI_FURNISHED", label: "Semi-furnished" },
  { value: "UNFURNISHED", label: "Unfurnished" },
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

const HOME_AMENITIES = null; // homes can use the whole list
const PG_AMENITIES = /wi-?fi|internet|laundry|washing|power|backup|cctv|security|housekeeping|lift|ac\b|air|geyser|water|tv|fridge|refrigerator|parking|common|dining|kitchen/i;
const COMMERCIAL_AMENITIES = /lift|power|backup|cctv|security|parking|fire|cafeteria|canteen|ac\b|air|water|washroom|reception|wi-?fi|internet|generator|conference|visitor/i;
const PLOT_AMENITIES = /water|electric|drain|sewer|gated|security|park|street|road|garden|club|cctv|fenc|boundary/i;

// Fields follow the client's "new input box" list. The owner is asked only a few of them; the partner who
// visits the property fills in the rest.
export const TYPE_SPECS: Record<PropertyTypeKey, TypeSpec> = {
  APARTMENT: {
    type: "APARTMENT",
    label: "Flat / apartment",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", societyName: "Society / tower name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_LUXURY,
    extras: [
      num("balconies", "Balconies"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("topFloor", "Top floor"),
      num("parkingSpaces", "Car parking slots"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("viewType", "View", [{ value: "PARK", label: "Park view" }, { value: "GOLF", label: "Golf course view" }, { value: "CITY", label: "City skyline view" }, { value: "POOL", label: "Pool view" }, { value: "NONE", label: "None" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("propertyAge", "Age of property", [{ value: "NEW", label: "New / under 1 year" }, { value: "1_5", label: "1 – 5 years" }, { value: "5_10", label: "5 – 10 years" }, { value: "10_PLUS", label: "10+ years" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  BUILDER_FLOOR: {
    type: "BUILDER_FLOOR",
    label: "Builder apartment",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Built-up area (sqft)", societyName: "Society / building name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      num("balconies", "Balconies"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("topFloor", "Top floor"),
      num("parkingSpaces", "Car parking slots"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("waterSupply", "Water supply", [{ value: "MUNICIPAL", label: "Municipal / authority" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("separateMeter", "Separate electricity meter"),
      yesNo("securityGuard", "Security guard"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("generator", "Electricity generator"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  INDEPENDENT_HOUSE: {
    type: "INDEPENDENT_HOUSE",
    label: "House",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Built-up area (sqft)", floorNumber: "Floor you are giving (ground = 0)", totalFloors: "Floors in the house" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("plotAreaSqft", "Plot area", "sqft"),
      sel("kitchenType", "Kitchen", [{ value: "SEMI_FURNISHED", label: "Semi-furnished" }, { value: "FURNISHED", label: "Furnished" }, { value: "MODULAR", label: "Modular kitchen" }]),
      sel("constructionStatus", "Construction status", [{ value: "READY", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "RESALE", label: "Resale" }, { value: "NEW_BUILT", label: "Newly built" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      num("parkingSpaces", "Car parking slots"),
      sel("propertyAge", "Age of property", [{ value: "NEW", label: "New / under 1 year" }, { value: "1_5", label: "1 – 5 years" }, { value: "5_10", label: "5 – 10 years" }, { value: "10_PLUS", label: "10+ years" }]),
      sel("waterSupply", "Water supply", [{ value: "MUNICIPAL", label: "Municipal / authority" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      yesNo("bankLoan", "Bank loan available"),
      yesNo("separateEntrance", "Separate entrance"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  VILLA: {
    type: "VILLA",
    label: "Villa",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Built-up / super built-up area (sqft)", totalFloors: "Floors in the villa", societyName: "Township / society name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("plotAreaSqft", "Plot area", "sqft"),
      sel("constructionStatus", "Construction status", [{ value: "READY", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "RESALE", label: "Resale" }, { value: "NEW_BUILT", label: "Newly built" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      num("parkingSpaces", "Car parking slots"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("waterSupply", "Water supply", [{ value: "MUNICIPAL", label: "Municipal / authority" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }]),
      sel("propertyAge", "Age of property", [{ value: "NEW", label: "New / under 1 year" }, { value: "1_5", label: "1 – 5 years" }, { value: "5_10", label: "5 – 10 years" }, { value: "10_PLUS", label: "10+ years" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("basement", "Basement"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
      yesNo("gatedCommunity", "Gated entry"),
      yesNo("privateGarden", "Private garden / lawn"),
      yesNo("servantQuarter", "Servant quarter"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  FARM_HOUSE: {
    type: "FARM_HOUSE",
    label: "Farm house",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("lawnAreaSqft", "Open green lawn area", "sqft"),
      sel("constructionStatus", "Construction status", [{ value: "READY", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "RESALE", label: "Resale" }, { value: "NEW_BUILT", label: "Newly built" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      num("parkingSpaces", "Internal parking (cars)"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("waterSupply", "Water supply", [{ value: "MUNICIPAL", label: "Municipal / authority" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("security24x7", "24x7 security"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("kidsPlayZone", "Kids play zone"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  PENTHOUSE: {
    type: "PENTHOUSE",
    label: "Penthouse",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", societyName: "Society / tower name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_LUXURY,
    extras: [
      num("terraceAreaSqft", "Terrace area", "sqft"),
      num("balconies", "Balconies"),
      num("parkingSpaces", "Car parking slots"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("viewType", "View", [{ value: "PARK", label: "Park view" }, { value: "GOLF", label: "Golf course view" }, { value: "CITY", label: "City skyline view" }, { value: "POOL", label: "Pool view" }, { value: "NONE", label: "None" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("propertyAge", "Age of property", [{ value: "NEW", label: "New / under 1 year" }, { value: "1_5", label: "1 – 5 years" }, { value: "5_10", label: "5 – 10 years" }, { value: "10_PLUS", label: "10+ years" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("privateTerrace", "Private open roof terrace"),
      yesNo("jacuzzi", "Jacuzzi"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  DUPLEX: {
    type: "DUPLEX",
    label: "Duplex",
    fields: ["bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit", "bachelorFriendly"],
    labels: { areaSqft: "Super built-up area (sqft)", floorNumber: "Starting floor", societyName: "Society / colony name" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      num("balconies", "Balconies"),
      num("parkingSpaces", "Car parking slots"),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      sel("constructionStatus", "Construction status", [{ value: "READY", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "RESALE", label: "Resale" }, { value: "NEW_BUILT", label: "Newly built" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("propertyAge", "Age of property", [{ value: "NEW", label: "New / under 1 year" }, { value: "1_5", label: "1 – 5 years" }, { value: "5_10", label: "5 – 10 years" }, { value: "10_PLUS", label: "10+ years" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("basement", "Basement"),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  PG: {
    type: "PG",
    label: "PG / co-living",
    fields: ["pgGender", "pgSharing", "foodIncluded", "furnishing", "floorNumber", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { floorNumber: "Floor", societyName: "PG / society name", maintenanceCharges: "Maintenance / utility charges (₹ / month)" },
    required: ["pgGender", "pgSharing"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("preferredTenants", "Preferred tenants", [{ value: "STUDENTS", label: "Students" }, { value: "PROFESSIONALS", label: "Working professionals" }, { value: "BOTH", label: "Both" }]),
      sel("mealPlan", "Meal plan", [{ value: "NONE", label: "Without food" }, { value: "BREAKFAST_DINNER", label: "Breakfast + dinner" }, { value: "THREE", label: "Breakfast + lunch + dinner" }]),
      sel("roomType", "Rooms", [{ value: "AC", label: "AC" }, { value: "NON_AC", label: "Non-AC" }, { value: "BOTH", label: "Both available" }]),
      sel("parkingType", "Car parking", [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }]),
      num("totalBeds", "Total beds in the PG"),
      num("noticePeriodDays", "Notice period", "days"),
      { key: "gateClosingTime", label: "Gate closing time", kind: "text", placeholder: "e.g. 11:00 PM" },
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("attachedWashroom", "Attached washroom"),
      yesNo("bed", "Bed with mattress"),
      yesNo("wardrobe", "Personal wardrobe"),
      yesNo("studyTable", "Study table & chair"),
      yesNo("wifi", "Wi-Fi / high-speed internet"),
      yesNo("geyser", "Geyser"),
      yesNo("roWater", "RO drinking water"),
      yesNo("washingMachine", "Washing machine"),
      yesNo("laundry", "Laundry service"),
      yesNo("housekeeping", "Daily housekeeping"),
      yesNo("visitorsAllowed", "Visitors allowed"),
    ],
    amenityPattern: PG_AMENITIES,
    otherRooms: false,
  },
  PLOT: {
    type: "PLOT",
    label: "Plot",
    fields: ["areaSqft", "facingDirection", "societyName", "securityDeposit"],
    labels: { areaSqft: "Total plot area (sqft)", societyName: "Layout / project name" },
    required: ["areaSqft"],
    extras: [
      sel("plotType", "Land type", [{ value: "RESIDENTIAL", label: "Residential" }, { value: "COMMERCIAL", label: "Commercial" }, { value: "INDUSTRIAL", label: "Industrial" }, { value: "INSTITUTIONAL", label: "Institutional" }, { value: "AGRICULTURAL", label: "Agricultural" }]),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("plotLengthFt", "Length", "ft"),
      num("plotWidthFt", "Width", "ft"),
      num("roadWidthFt", "Width of the road in front", "ft"),
      sel("ownershipType", "Title & approval", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LEASEHOLD", label: "Leasehold (authority allotted)" }, { value: "SOCIETY", label: "Society allotted" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      yesNo("bankLoan", "Bank loan available"),
      yesNo("boundaryWall", "Boundary wall / fencing"),
      yesNo("leaseStatus", "Already on lease"),
      yesNo("cornerPlot", "Corner plot"),
      yesNo("gatedLayout", "In a gated layout"),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  LAND: {
    type: "LAND",
    label: "Land",
    fields: ["facingDirection", "securityDeposit"],
    required: [],
    extras: [
      sel("plotType", "Land type", [{ value: "RESIDENTIAL", label: "Residential" }, { value: "COMMERCIAL", label: "Commercial" }, { value: "INDUSTRIAL", label: "Industrial" }, { value: "INSTITUTIONAL", label: "Institutional" }, { value: "AGRICULTURAL", label: "Agricultural" }]),
      num("landArea", "Land area"),
      sel("landUnit", "Area unit", [{ value: "BIGHA", label: "Bigha" }, { value: "ACRE", label: "Acre" }]),
      sel("ownershipType", "Title & approval", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LEASEHOLD", label: "Leasehold (authority allotted)" }, { value: "SOCIETY", label: "Society allotted" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      yesNo("tubewell", "Tubewell / water source"),
      yesNo("electricity", "Electricity connection"),
      yesNo("boundaryWall", "Boundary wall / fencing"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("leaseStatus", "Already on lease"),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  COMMERCIAL_PLOT: {
    type: "COMMERCIAL_PLOT",
    label: "Commercial plot",
    fields: ["areaSqft", "facingDirection", "securityDeposit"],
    labels: { areaSqft: "Total plot area (sqft)" },
    required: ["areaSqft"],
    extras: [
      sel("plotFormat", "Plot format", [{ value: "AUTHORITY", label: "Authority sector commercial plot" }, { value: "HIGH_STREET", label: "High-street market plot" }, { value: "MALL", label: "Mall / complex plot" }, { value: "MIXED", label: "Mixed-use commercial land" }]),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      sel("ownershipType", "Title & approval", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LEASEHOLD", label: "Leasehold (authority allotted)" }, { value: "SOCIETY", label: "Society allotted" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      yesNo("boundaryWall", "Boundary wall / fencing"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("leaseStatus", "Already on lease"),
      yesNo("waterConnection", "Water connection"),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  OFFICE: {
    type: "OFFICE",
    label: "Office space",
    fields: ["areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Super built-up area (sqft)", societyName: "Business park / tower name" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      num("seats", "Work stations"),
      num("cabins", "Cabins"),
      num("directorCabins", "Director cabins"),
      num("managerCabins", "Manager cabins"),
      num("conferenceRooms", "Conference rooms"),
      num("meetingRooms", "Meeting rooms"),
      num("washrooms", "Washrooms"),
      sel("washroomType", "Washroom type", [{ value: "PRIVATE", label: "Private" }, { value: "COMMON", label: "Common" }]),
      sel("pantryType", "Pantry", [{ value: "COVERED", label: "Covered" }, { value: "UNCOVERED", label: "Uncovered" }]),
      num("parkingSpaces", "Car parking slots"),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("reception", "Reception"),
      yesNo("waitingArea", "Waiting area"),
      yesNo("ac", "AC installed"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("cafeteria", "Cafeteria"),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  SHOP: {
    type: "SHOP",
    label: "Shop / showroom",
    fields: ["areaSqft", "carpetAreaSqft", "floorNumber", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Super built-up area (sqft)", floorNumber: "Floor (ground = 0)", societyName: "Market / mall / complex name" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      sel("shopType", "Shop type", [{ value: "MARKET", label: "Market shop" }, { value: "COMPLEX", label: "Society / commercial complex shop" }, { value: "MALL", label: "Mall retail shop" }]),
      sel("floorLevel", "Floor level", [{ value: "LOWER_GROUND", label: "Lower ground (basement)" }, { value: "GROUND", label: "Ground floor" }, { value: "FIRST", label: "1st floor" }, { value: "UPPER", label: "Food court / upper floor" }]),
      sel("position", "Position", [{ value: "MAIN_ROAD", label: "Main-road facing" }, { value: "CORNER", label: "Corner (2 sides open)" }, { value: "INNER", label: "Inner corridor" }, { value: "PLAZA", label: "Plaza / courtyard facing" }, { value: "MALL_UNIT", label: "Indoor mall unit" }]),
      sel("entranceType", "Entrance", [{ value: "SHUTTER", label: "Rolling shutter" }, { value: "GLASS", label: "Toughened glass front" }, { value: "BOOTH", label: "Booth" }]),
      sel("washroomType", "Washroom type", [{ value: "PRIVATE", label: "Private" }, { value: "COMMON", label: "Common" }]),
      sel("shopUse", "Shop used for", [{ value: "RETAIL", label: "Retail / showroom" }, { value: "GROCERY", label: "Grocery / pharmacy" }, { value: "SALON", label: "Salon / clinic" }, { value: "BANK", label: "Bank / ATM" }]),
      { key: "suitableFor", label: "Suitable for", kind: "text", placeholder: "e.g. showroom, clinic" },
      num("frontageFt", "Frontage (width on the road)", "ft"),
      num("parkingSpaces", "Car parking slots"),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("waterConnection", "Water connection"),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("fireNoc", "Fire NOC"),
      yesNo("washroom", "Washroom inside"),
      yesNo("mainRoadFacing", "Main-road facing"),
      yesNo("mezzanine", "Mezzanine / extra floor"),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  CAFE_RESTAURANT: {
    type: "CAFE_RESTAURANT",
    label: "Cafe / restaurant",
    fields: ["areaSqft", "carpetAreaSqft", "floorNumber", "furnishing", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Super built-up area (sqft)", floorNumber: "Floor (ground = 0)", societyName: "Market / mall / building name" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      sel("spaceFormat", "Space format", [{ value: "FINE_DINE", label: "Fine dine" }, { value: "CASUAL", label: "Casual dine restaurant" }, { value: "LOUNGE_BAR", label: "Lounge / bar" }, { value: "ROOFTOP", label: "Rooftop / terrace dining" }]),
      sel("locationType", "Location type", [{ value: "HIGH_STREET", label: "High-street market" }, { value: "PLAZA", label: "Society commercial plaza / ground floor" }, { value: "MALL", label: "Mall / food court" }, { value: "INDEPENDENT", label: "Independent building" }, { value: "HIGHWAY", label: "Highway / expressway belt" }]),
      sel("position", "Position", [{ value: "MAIN_ROAD", label: "Main-road facing" }, { value: "CORNER", label: "Corner (2 sides open)" }, { value: "INNER", label: "Inner corridor" }, { value: "PLAZA", label: "Plaza / courtyard facing" }, { value: "MALL_UNIT", label: "Indoor mall unit" }]),
      sel("floorLevel", "Floor level", [{ value: "LOWER_GROUND", label: "Lower ground (basement)" }, { value: "GROUND", label: "Ground floor" }, { value: "FIRST", label: "1st floor" }, { value: "UPPER", label: "Food court / upper floor" }]),
      num("seatingAreaSqft", "Seating area", "sqft"),
      num("kitchenAreaSqft", "Kitchen area", "sqft"),
      num("chairs", "Number of chairs"),
      num("tables", "Number of tables"),
      sel("entranceType", "Entrance", [{ value: "SHUTTER", label: "Rolling shutter" }, { value: "GLASS", label: "Toughened glass front" }, { value: "BOOTH", label: "Booth" }]),
      sel("washroomType", "Washroom type", [{ value: "PRIVATE", label: "Private" }, { value: "COMMON", label: "Common" }]),
      { key: "customerParking", label: "Customer parking / valet", kind: "text", placeholder: "e.g. cars and two-wheelers" },
      sel("constructionStatus", "Construction status", [{ value: "READY", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "RESALE", label: "Resale" }, { value: "NEW_BUILT", label: "Newly built" }]),
      sel("titleStatus", "Title / loan status", [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }]),
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("outdoorSeating", "Outdoor / open seating"),
      yesNo("furniture", "Furniture"),
      yesNo("counter", "Counter"),
      yesNo("lighting", "Lighting"),
      yesNo("ac", "AC installed"),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("waterConnection", "Water connection"),
      yesNo("cctv", "CCTV"),
      yesNo("fireNoc", "Fire NOC"),
      yesNo("security24x7", "24x7 security"),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  WAREHOUSE: {
    type: "WAREHOUSE",
    label: "Warehouse / godown",
    fields: ["areaSqft", "facingDirection", "societyName", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Covered shed / built-up area (sqft)", societyName: "Industrial park / estate name" },
    required: ["areaSqft"],
    extras: [
      sel("warehouseFormat", "Warehouse format", [{ value: "PEB", label: "Pre-engineered building shed" }, { value: "RCC", label: "RCC industrial godown" }, { value: "COLD", label: "Cold storage" }, { value: "LOGISTICS", label: "Logistics park" }, { value: "SHED", label: "Covered shed" }]),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("landAreaSqft", "Total land area", "sqft"),
      num("clearHeightFt", "Clear height", "ft"),
      num("loadingDocks", "Loading docks"),
      num("powerLoadKw", "Power load", "kW"),
      sel("flooring", "Flooring / structure", [{ value: "RCC", label: "RCC" }, { value: "PEB", label: "PEB shed" }, { value: "INDUSTRIAL", label: "Industrial flooring" }]),
      sel("truckAccess", "Vehicle access", [{ value: "SMALL", label: "Small vehicles" }, { value: "TRUCK", label: "Trucks" }, { value: "CONTAINER", label: "40 ft container" }]),
      sel("floorLevel", "Floor level", [{ value: "LOWER_GROUND", label: "Lower ground (basement)" }, { value: "GROUND", label: "Ground floor" }, { value: "FIRST", label: "1st floor" }, { value: "UPPER", label: "Food court / upper floor" }]),
      sel("position", "Position", [{ value: "MAIN_ROAD", label: "Main-road facing" }, { value: "CORNER", label: "Corner (2 sides open)" }, { value: "INNER", label: "Inner corridor" }, { value: "PLAZA", label: "Plaza / courtyard facing" }, { value: "MALL_UNIT", label: "Indoor mall unit" }]),
      { key: "nearBy", label: "Near by (landmark)", kind: "text", placeholder: "e.g. near the bus stand" },
      sel("powerBackup", "Power backup", [{ value: "NONE", label: "None" }, { value: "PARTIAL", label: "Partial (lights & fans)" }, { value: "FULL", label: "Full" }]),
      yesNo("rollingShutter", "Rolling shutters"),
      yesNo("openParking", "Open parking"),
      yesNo("fireNoc", "Fire NOC"),
      yesNo("washroom", "Washroom"),
      yesNo("waterConnection", "Water connection"),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("officeSpace", "Office space inside"),
      yesNo("fireSafety", "Fire-safety system"),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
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
  const details = cleanTypeDetails(spec, input.typeDetails);
  out.typeDetails = details;
  if (!out.areaSqft && spec.fields.includes("areaSqft") && typeof details?.areaGaj === "number") out.areaSqft = Math.round(details.areaGaj * 9);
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

/** Types whose size is also entered / shown in gaj (1 gaj = 9 sq ft). */
export const showsGaj = (type: string) => ["WAREHOUSE", "SHOP", "PLOT", "FARM_HOUSE"].includes(type);
export const gajOfSqft = (sqft: string) => (Number(sqft) > 0 ? String(Math.round((Number(sqft) / 9) * 100) / 100) : "");
export const sqftOfGaj = (gaj: string) => (Number(gaj) > 0 ? String(Math.round(Number(gaj) * 9)) : "");
