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
  | "WAREHOUSE"
  | "BUSINESS_SETUP";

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
  /** A bigger, multi-line text box. */
  long?: boolean;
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

const OPT_BIZ_STATUS: Option[] = [{ value: "RUNNING", label: "Running" }, { value: "VACANT", label: "Vacant" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "BARE_SHELL", label: "Bare shell" }];
const OPT_PARK_TYPE: Option[] = [{ value: "COVERED", label: "Covered" }, { value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }];
const OPT_PARK_BO: Option[] = [{ value: "BASEMENT", label: "Basement" }, { value: "OPEN", label: "Open" }];
const OPT_VIEW: Option[] = [{ value: "PARK", label: "Park view" }, { value: "GOLF", label: "Golf course view" }, { value: "CITY", label: "City skyline view" }, { value: "POOL", label: "Pool view" }, { value: "NONE", label: "None" }];
const OPT_TITLE: Option[] = [{ value: "FREEHOLD", label: "Freehold" }, { value: "LOAN_AVAILABLE", label: "Bank loan available" }, { value: "LOAN_PENDING", label: "Loan pending" }];
const OPT_PROP_STATUS: Option[] = [{ value: "READY_TO_MOVE", label: "Ready to move" }, { value: "UNDER_CONSTRUCTION", label: "Under construction" }, { value: "NEW_LAUNCH", label: "New launch" }];
const OPT_WATER: Option[] = [{ value: "MUNICIPAL", label: "Municipal / authority" }, { value: "BOREWELL", label: "Borewell" }, { value: "BOTH", label: "Both" }];
const OPT_KITCHEN: Option[] = [{ value: "SEMI_FURNISHED", label: "Semi-furnished" }, { value: "FURNISHED", label: "Furnished" }, { value: "MODULAR", label: "Modular kitchen" }];
const OPT_PANTRY: Option[] = [{ value: "COVERED", label: "Covered" }, { value: "UNCOVERED", label: "Uncovered" }];
const OPT_WASHROOM: Option[] = [{ value: "PRIVATE", label: "Private" }, { value: "COMMON", label: "Common" }];
const OPT_ENTRANCE: Option[] = [{ value: "SHUTTER", label: "Rolling shutter" }, { value: "GLASS", label: "Toughened glass front" }, { value: "BOTH", label: "Both" }];
const OPT_FLOOR_LEVEL: Option[] = [{ value: "LOWER_GROUND", label: "Lower ground (basement)" }, { value: "GROUND", label: "Ground floor" }, { value: "FIRST", label: "1st floor" }, { value: "UPPER", label: "Food court / upper floor" }];
const OPT_FLOOR_LEVEL_WH: Option[] = [{ value: "LOWER_GROUND", label: "Lower ground (basement)" }, { value: "GROUND", label: "Ground floor" }, { value: "FIRST", label: "1st floor" }, { value: "UPPER", label: "Upper floor" }];
const OPT_POS_SHOP: Option[] = [{ value: "MAIN_ROAD", label: "Main-road facing" }, { value: "CORNER", label: "Corner shop (2 sides open)" }, { value: "INNER", label: "Inner corridor shop / basement" }];
const OPT_POS_CAFE: Option[] = [{ value: "MAIN_ROAD", label: "Main-road facing" }, { value: "CORNER", label: "Corner (2 sides open)" }, { value: "PLAZA", label: "Plaza / courtyard facing" }, { value: "MALL_UNIT", label: "Indoor mall unit" }];
const OPT_TX_LEASE: Option[] = [{ value: "SALE", label: "Sale" }, { value: "LEASE", label: "Long-term lease" }];
const OPT_TX_RENT: Option[] = [{ value: "RENT", label: "Rent" }, { value: "LEASE", label: "Lease" }];
const OPT_TX_WH: Option[] = [{ value: "RENT", label: "Rent" }, { value: "LEASE", label: "Lease" }, { value: "SALE", label: "Outright sale" }];
const OPT_LAND_TYPE: Option[] = [{ value: "RESIDENTIAL", label: "Residential land" }, { value: "COMMERCIAL", label: "Commercial land" }, { value: "INDUSTRIAL", label: "Industrial land" }, { value: "INSTITUTIONAL", label: "Institutional land" }, { value: "AGRICULTURAL", label: "Agricultural land" }];
const OPT_PLOT_TYPE: Option[] = [{ value: "RESIDENTIAL", label: "Residential plot" }, { value: "COMMERCIAL", label: "Commercial plot" }, { value: "INDUSTRIAL", label: "Industrial plot" }, { value: "INSTITUTIONAL", label: "Institutional plot" }, { value: "AGRICULTURAL", label: "Agricultural plot" }];
const OPT_OWNERSHIP: Option[] = [{ value: "FREEHOLD", label: "Freehold" }, { value: "LEASEHOLD", label: "Leasehold (authority allotted)" }];
const OPT_TENURE: Option[] = [{ value: "11M", label: "11 months" }, { value: "1Y", label: "1 year" }, { value: "3Y", label: "3 years" }, { value: "5Y", label: "5 years" }, { value: "9Y", label: "9 years" }, { value: "15Y", label: "15 years" }, { value: "30Y", label: "30 years" }, { value: "99Y", label: "99 years" }];
const OPT_LAND_UNIT: Option[] = [{ value: "BIGHA", label: "Bigha" }, { value: "ACRE", label: "Acre" }];
const OPT_AREA_UNIT: Option[] = [{ value: "SQFT", label: "Sq. Ft. (Square Feet)" }, { value: "GAJ", label: "Gaj (Sq. Yards)" }, { value: "SQM", label: "Sq. Meters (sq.m)" }, { value: "ACRE", label: "Acre" }, { value: "HECTARE", label: "Hectare" }, { value: "GUNTHA", label: "Guntha (MH / KA / TS)" }, { value: "CENT", label: "Cent (KL / TN / KA)" }, { value: "GROUND", label: "Ground (Tamil Nadu)" }, { value: "BIGHA_UP", label: "Bigha (UP / MP Pucca)" }, { value: "BIGHA_WB", label: "Bigha (WB / Bihar)" }, { value: "KANAL", label: "Kanal (Punjab / HR)" }, { value: "MARLA", label: "Marla (North India)" }, { value: "KATTHA", label: "Kattha / Biswa" }];
const OPT_TENANTS: Option[] = [{ value: "STUDENTS", label: "Students" }, { value: "PROFESSIONALS", label: "Working professionals" }, { value: "BOTH", label: "Both" }];
const OPT_MEAL: Option[] = [{ value: "BREAKFAST_DINNER", label: "Breakfast + dinner" }, { value: "BREAKFAST_LUNCH_DINNER", label: "Breakfast + lunch + dinner (3 times)" }];
const OPT_ROOMAC: Option[] = [{ value: "AC", label: "AC" }, { value: "NON_AC", label: "Non-AC" }];
const OPT_SHOP_TYPE: Option[] = [{ value: "MARKET", label: "Market shop" }, { value: "COMPLEX", label: "Society / commercial complex shop" }, { value: "MALL", label: "Mall retail shop" }];
const OPT_CUSTOMER_PARKING: Option[] = [{ value: "OPEN", label: "Open Parking" }, { value: "RESERVED", label: "Reserved / Personal Parking" }, { value: "COVERED", label: "Covered / Basement Parking" }, { value: "VALET", label: "Valet Parking" }, { value: "SHARED", label: "Shared / Common Parking" }, { value: "NONE", label: "No Parking" }];
const OPT_WH_USE: Option[] = [{ value: "ECOMMERCE", label: "E-commerce Fulfillment / Dark Store" }, { value: "QUICK_COMMERCE", label: "Quick-commerce Delivery Hub" }, { value: "RETAIL", label: "Retail Store / Supermarket" }, { value: "SHOWROOM", label: "Showroom / Display Center" }, { value: "GROCERY", label: "Grocery / Kirana Distribution" }, { value: "FMCG", label: "FMCG Distribution & Stocking" }, { value: "PHARMA", label: "Pharma / Medical Storage" }, { value: "AUTO_EV", label: "Auto Parts / EV Service Center" }, { value: "ELECTRONICS", label: "Electronics & Appliances Storage" }, { value: "HARDWARE", label: "Hardware & Building Material" }, { value: "TILES", label: "Tiles and Sanitaryware Warehouse" }, { value: "GARMENTS", label: "Garments / Apparel Stockroom" }, { value: "FOOD", label: "Food Processing / Cloud Kitchen" }, { value: "PACKAGING", label: "Packaging / Printing Unit" }, { value: "COURIER", label: "Courier / Parcel Sorting Hub" }, { value: "PAINTS_CHEM", label: "Paints & Chemicals Storage" }, { value: "FURNITURE", label: "Furniture & Home Decor" }, { value: "FITNESS", label: "Gym / Fitness Studio / Sports Arena" }, { value: "EVENTS", label: "Banquet / Event Setup Storage" }, { value: "MANUFACTURING", label: "Light Manufacturing / Workshop" }, { value: "GENERAL", label: "General Storage / Other Commercial" }, { value: "OTHER", label: "Custom / Other" }];
const OPT_SPACE: Option[] = [{ value: "FINE_DINE", label: "Fine dine" }, { value: "CASUAL", label: "Casual dine restaurant" }, { value: "LOUNGE_BAR", label: "Lounge / bar" }, { value: "ROOFTOP", label: "Rooftop / terrace dining" }];
const OPT_LOCTYPE: Option[] = [{ value: "HIGH_STREET", label: "High-street market" }, { value: "PLAZA", label: "Society commercial plaza / ground floor" }, { value: "MALL", label: "Mall / food court" }, { value: "INDEPENDENT", label: "Independent building" }];
const OPT_WH_FORMAT: Option[] = [{ value: "PEB", label: "PEB Shed (Pre-engineered building)" }, { value: "RCC", label: "RCC Godown / Building" }, { value: "SHED", label: "Covered Shed (Tin / Sheet Roof)" }, { value: "OPEN_YARD", label: "Open Yard / Fenced Land" }, { value: "COLD", label: "Cold Storage / Temperature-Controlled" }, { value: "LOGISTICS", label: "Logistics Park Unit" }, { value: "BONDED", label: "Bonded Warehouse (Import / Export)" }, { value: "BASEMENT", label: "Basement / Ground Floor Hall" }, { value: "AGRO", label: "Agro / Silo Structure" }, { value: "CHEMICAL", label: "Chemical / Hazmat Approved Structure" }, { value: "OTHER", label: "Custom / Other" }];
const OPT_PLOT_FORMAT: Option[] = [{ value: "AUTHORITY", label: "Authority sector commercial plot" }, { value: "HIGH_STREET", label: "High-street market plot" }, { value: "MALL", label: "Mall / complex plot" }, { value: "MIXED", label: "Mixed-use commercial plot" }];

const cnt = (key: string, label: string, max: number): ExtraField => ({ key, label, kind: "select", options: Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) });
const long = (key: string, label: string, placeholder: string): ExtraField => ({ key, label, kind: "text", placeholder, long: true });
const txt = (key: string, label: string, placeholder?: string): ExtraField => ({ key, label, kind: "text", placeholder });

// Fields follow the client's per-type field list (tools/gen_type_specs.py generates this block and the Dart mirror).
export const TYPE_SPECS: Record<PropertyTypeKey, TypeSpec> = {
  APARTMENT: {
    type: "APARTMENT",
    label: "Flat / apartment",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Society / tower name", totalFloors: "Total floors in the building", areaSqft: "Super built-up area (sqft)", floorNumber: "Floor number (ground = 0)" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_LUXURY,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      cnt("balconies", "Balconies", 5),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("topFloor", "Top floor"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("powerBackup", "Power backup"),
      cnt("parkingSpaces", "Car parking slots", 3),
      sel("parkingType", "Car parking", OPT_PARK_BO),
      sel("viewType", "View", OPT_VIEW),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
      yesNo("gatedCommunity", "Gated entry"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  BUILDER_FLOOR: {
    type: "BUILDER_FLOOR",
    label: "Builder apartment",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Society / tower name", totalFloors: "Total floors in the building", areaSqft: "Flat built-up area (sqft)", floorNumber: "Floor number (ground = 0)" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      cnt("balconies", "Balconies", 3),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      sel("waterSupply", "Water supply", OPT_WATER),
      yesNo("separateMeter", "Separate electricity meter"),
      yesNo("securityGuard", "Security guard"),
      yesNo("cctv", "CCTV"),
      yesNo("gasPipeline", "Gas pipeline"),
      yesNo("generator", "Electricity generator"),
      yesNo("security24x7", "Security 24x7"),
      yesNo("powerBackup", "Power backup"),
      sel("parkingType", "Car parking", OPT_PARK_TYPE),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  INDEPENDENT_HOUSE: {
    type: "INDEPENDENT_HOUSE",
    label: "House",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "totalFloors", "furnishing", "facingDirection", "securityDeposit"],
    labels: { societyName: "Society / tower name", areaSqft: "Area (sqft)", totalFloors: "Total floors" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      sel("kitchenType", "Kitchen", OPT_KITCHEN),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  VILLA: {
    type: "VILLA",
    label: "Villa",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Society / tower name", areaSqft: "Built-up / super built-up area (sqft)", carpetAreaSqft: "Carpet area (sqft)", totalFloors: "Floors in the villa" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("basement", "Basement"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
      yesNo("gatedCommunity", "Gated entry"),
      yesNo("powerBackup", "Power backup"),
      sel("waterSupply", "Water supply", OPT_WATER),
      sel("parkingType", "Car parking", OPT_PARK_TYPE),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  FARM_HOUSE: {
    type: "FARM_HOUSE",
    label: "Farm house",
    fields: ["societyName", "areaSqft", "carpetAreaSqft", "bedrooms", "bathrooms", "furnishing", "facingDirection", "securityDeposit"],
    labels: { societyName: "Society / tower name", areaSqft: "Super built-up area (sqft)" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      yesNo("greenLawn", "Open green park / lawn area"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("security24x7", "24x7 security"),
      yesNo("powerBackup", "Power backup"),
      sel("waterSupply", "Water supply", OPT_WATER),
      sel("parkingType", "Car parking", OPT_PARK_TYPE),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("kidsPlayZone", "Kids play zone"),
      num("parkingSpaces", "Parking capacity (cars)"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  PENTHOUSE: {
    type: "PENTHOUSE",
    label: "Penthouse",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Society / tower name", areaSqft: "Size (sqft) / super built-up area" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_LUXURY,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      cnt("balconies", "Balconies", 5),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("openRoofTerrace", "Open roof terrace"),
      yesNo("privateTerrace", "Private open roof terrace"),
      yesNo("jacuzzi", "Jacuzzi"),
      yesNo("powerBackup", "Power backup"),
      cnt("parkingSpaces", "Car parking slots", 3),
      sel("parkingType", "Car parking", OPT_PARK_BO),
      sel("viewType", "View", OPT_VIEW),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
      yesNo("gatedCommunity", "Gated entry"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  DUPLEX: {
    type: "DUPLEX",
    label: "Duplex",
    fields: ["societyName", "bedrooms", "bathrooms", "areaSqft", "carpetAreaSqft", "totalFloors", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Society / tower name", areaSqft: "Size (sqft) / super built-up area", totalFloors: "Floor number" },
    required: ["bedrooms", "areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      yesNo("usableAsPg", "Can also be used as PG"),
      yesNo("usableAsAirbnb", "Can also be used as Airbnb / short stay"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      txt("pinCode", "Pin code", "6-digit pin code"),
      yesNo("studyRoom", "Study room"),
      yesNo("servantRoom", "Servant room"),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("gasPipeline", "Gas pipeline"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("basement", "Basement"),
      yesNo("powerBackup", "Power backup"),
      sel("parkingType", "Car parking", OPT_PARK_TYPE),
      yesNo("liftAvailable", "Lift available"),
      yesNo("clubhouse", "Clubhouse"),
      yesNo("swimmingPool", "Swimming pool"),
      yesNo("gym", "Gym"),
      yesNo("park", "Park / green belt"),
      yesNo("security24x7", "24x7 security"),
      yesNo("gatedCommunity", "Gated entry"),
    ],
    amenityPattern: HOME_AMENITIES,
    otherRooms: false,
  },
  PG: {
    type: "PG",
    label: "PG / co-living",
    fields: ["societyName", "pgSharing", "pgGender", "foodIncluded", "floorNumber", "totalFloors", "securityDeposit"],
    labels: { totalFloors: "Total floors in the building", societyName: "Builder apartment / society name", floorNumber: "Floor number (ground = 0)" },
    required: ["pgGender", "pgSharing"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("washroomType", "Washroom type", OPT_WASHROOM),
      sel("preferredTenants", "Preferred tenants", OPT_TENANTS),
      sel("mealPlan", "Meal plan", OPT_MEAL),
      yesNo("bed", "Bed with mattress"),
      yesNo("wardrobe", "Personal almirah / wardrobe"),
      yesNo("studyTable", "Study table & chair"),
      sel("roomType", "Rooms", OPT_ROOMAC),
      yesNo("wifi", "Wi-Fi / high-speed internet"),
      yesNo("geyser", "Geyser"),
      yesNo("roWater", "RO drinking water"),
      yesNo("powerBackup", "Power backup"),
      yesNo("washingMachine", "Washing machine"),
      sel("parkingType", "Car parking", OPT_PARK_BO),
    ],
    amenityPattern: PG_AMENITIES,
    otherRooms: false,
  },
  PLOT: {
    type: "PLOT",
    label: "Plot",
    fields: ["areaSqft", "facingDirection", "securityDeposit"],
    labels: { areaSqft: "Total plot area" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("plotType", "Plot type", OPT_PLOT_TYPE),
      sel("transactionType", "Transaction type", OPT_TX_LEASE),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("areaValue", "Area as listed"),
      sel("areaUnit", "Area unit", OPT_AREA_UNIT),
      yesNo("boundaryWall", "Boundary wall"),
      yesNo("electricity", "Electricity connection"),
      sel("ownershipType", "Ownership & approval", OPT_OWNERSHIP),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  LAND: {
    type: "LAND",
    label: "Land / Commercial Land",
    fields: ["facingDirection", "securityDeposit"],
    required: [],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("plotType", "Land type", OPT_LAND_TYPE),
      sel("transactionType", "Transaction type", OPT_TX_LEASE),
      num("landBigha", "Land area in bigha", "bigha"),
      num("landAcre", "Land area in acre", "acre"),
      num("areaValue", "Area as listed"),
      sel("areaUnit", "Area unit", OPT_AREA_UNIT),
      yesNo("tubewell", "Water source (tubewell)"),
      yesNo("electricity", "Electricity connection"),
      yesNo("boundaryWall", "Boundary wall"),
      sel("ownershipType", "Title & approval", OPT_OWNERSHIP),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("leaseStatus", "Lease status (on lease)"),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  COMMERCIAL_PLOT: {
    type: "COMMERCIAL_PLOT",
    label: "Commercial plot",
    fields: ["areaSqft", "facingDirection", "securityDeposit"],
    labels: { societyName: "Sector / colony / village belt", areaSqft: "Total plot area" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("plotFormat", "Plot format", OPT_PLOT_FORMAT),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("areaValue", "Area as listed"),
      sel("areaUnit", "Area unit", OPT_AREA_UNIT),
      yesNo("boundaryWall", "Boundary wall"),
      sel("ownershipType", "Title & approval", OPT_OWNERSHIP),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("leaseStatus", "Lease status (on lease)"),
      yesNo("waterConnection", "Water source"),
      sel("transactionType", "Transaction type", OPT_TX_LEASE),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: PLOT_AMENITIES,
    otherRooms: false,
  },
  OFFICE: {
    type: "OFFICE",
    label: "Office space",
    fields: ["floorNumber", "totalFloors", "areaSqft", "carpetAreaSqft", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { totalFloors: "Total floors in the building", areaSqft: "Super built-up area (sqft)", floorNumber: "Number of floors" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      num("cabins", "Cabins", undefined, "e.g. 1/2/3/4/5"),
      num("seats", "Work stations", undefined, "e.g. 1/2/3/4/5"),
      num("directorCabins", "Director cabins", undefined, "e.g. 1/2/3/4/5"),
      num("managerCabins", "Manager cabins", undefined, "e.g. 1/2/3/4/5"),
      num("conferenceRooms", "Conference rooms", undefined, "e.g. 1/2/3/4/5"),
      num("meetingRooms", "Meeting rooms", undefined, "e.g. 1/2/3/4/5"),
      yesNo("reception", "Reception"),
      yesNo("waitingArea", "Waiting area"),
      sel("pantryType", "Pantry", OPT_PANTRY),
      sel("washroomType", "Washrooms", OPT_WASHROOM),
      yesNo("powerBackup", "Power backup"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("ac", "AC"),
      yesNo("bankLoan", "Bank loan available"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  SHOP: {
    type: "SHOP",
    label: "Shop / showroom",
    fields: ["societyName", "areaSqft", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { societyName: "Belt name (sector / colony / village)", areaSqft: "Super built-up area" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      sel("shopType", "Shop title", OPT_SHOP_TYPE),
      sel("floorLevel", "Floor level", OPT_FLOOR_LEVEL),
      num("numberOfFloors", "Number of floors", undefined, "Floor number (e.g. 1/2/3/4/5)"),
      sel("position", "Position", OPT_POS_SHOP),
      sel("entranceType", "Entrance type", OPT_ENTRANCE),
      sel("washroomType", "Washroom", OPT_WASHROOM),
      yesNo("waterConnection", "Water connection"),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("powerBackup", "Power load & backup"),
      txt("shopUse", "Shop for use", "e.g. Grocery / ATM / Clinic / Salon"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("bankLoan", "Bank loan available"),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      yesNo("fireNoc", "Fire NOC"),
      sel("transactionType", "Transaction type", OPT_TX_RENT),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  CAFE_RESTAURANT: {
    type: "CAFE_RESTAURANT",
    label: "Cafe / restaurant",
    fields: ["areaSqft", "carpetAreaSqft", "furnishing", "facingDirection", "maintenanceCharges", "securityDeposit"],
    labels: { areaSqft: "Super built-up area (sqft)" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_COMMERCIAL,
    extras: [
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      sel("spaceFormat", "Space format", OPT_SPACE),
      sel("locationType", "Location type", OPT_LOCTYPE),
      sel("position", "Position & visibility", OPT_POS_CAFE),
      sel("floorLevel", "Floor level", OPT_FLOOR_LEVEL),
      num("numberOfFloors", "Number of floors", undefined, "Floor number (e.g. 1/2/3/4/5)"),
      num("seatingAreaSqft", "Seating area", "sqft"),
      num("kitchenAreaSqft", "Kitchen area", "sqft"),
      num("chairs", "Seating capacity: number of chairs"),
      num("tables", "Number of tables"),
      yesNo("outdoorSeating", "Outdoor / open seating (courtyard, sit-out, balcony, rooftop)"),
      yesNo("furniture", "Furniture"),
      yesNo("counter", "Counter"),
      yesNo("lighting", "Lighting"),
      yesNo("ac", "AC installed"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("bankLoan", "Bank loan available"),
      sel("entranceType", "Entrance type", OPT_ENTRANCE),
      sel("washroomType", "Washroom", OPT_WASHROOM),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("powerBackup", "Power load & backup"),
      yesNo("cctv", "CCTV"),
      yesNo("fireNoc", "Fire NOC"),
      yesNo("security24x7", "24x7 security"),
      sel("transactionType", "Transaction type", OPT_TX_RENT),
      yesNo("waterConnection", "Water supply"),
      sel("customerParking", "Parking", OPT_CUSTOMER_PARKING),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  WAREHOUSE: {
    type: "WAREHOUSE",
    label: "Warehouse / godown",
    fields: ["areaSqft", "facingDirection", "securityDeposit"],
    labels: { areaSqft: "Covered shed / built-up area" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      sel("warehouseFormat", "Warehouse format", OPT_WH_FORMAT),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
      num("areaValue", "Area as listed"),
      sel("areaUnit", "Area unit", OPT_AREA_UNIT),
      num("landAreaSqft", "Total land area", "sqft"),
      yesNo("rollingShutter", "Shutters / entry gates (rolling shutters)"),
      yesNo("openParking", "Open parking"),
      yesNo("fireNoc", "Fire NOC"),
      sel("transactionType", "Transaction type", OPT_TX_WH),
      sel("floorLevel", "Floor level", OPT_FLOOR_LEVEL_WH),
      num("numberOfFloors", "Number of floors", undefined, "Floor number (e.g. 1/2/3/4/5)"),
      sel("position", "Position", OPT_POS_SHOP),
      yesNo("washroom", "Washroom"),
      yesNo("waterConnection", "Water connection"),
      yesNo("commercialElectricity", "Commercial electricity"),
      yesNo("powerBackup", "Power load & backup"),
      sel("shopUse", "For use", OPT_WH_USE),
      yesNo("security24x7", "24x7 security"),
      yesNo("cctv", "CCTV"),
      num("officeCabin", "Office cabin", undefined, "e.g. 1/2/3/4/5"),
      yesNo("pantry", "Pantry"),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("bankLoan", "Bank loan available"),
      sel("leaseTenure", "Lease tenure", OPT_TENURE),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  BUSINESS_SETUP: {
    type: "BUSINESS_SETUP",
    label: "Commercial Properties",
    fields: ["societyName", "areaSqft", "facingDirection", "securityDeposit"],
    labels: { societyName: "Property name", areaSqft: "Total area" },
    required: ["areaSqft"],
    furnishingOptions: FURNISHED_HOME,
    extras: [
      long("businessType", "Business type", "Hotel / Paying Guest, School / College / Institute, Banquet Hall / Event Venue, Hospital, Petrol Pump, Gym, etc."),
      long("capacity", "Capacity", "Rooms, Baths, Seats, Dispensing Units or Sq. Ft. (e.g. 20 Rooms, 4 Baths)"),
      long("facilities", "Facilities & Amenities", "AC, Attached Washrooms, Wi-Fi, Power Backup, Lift, Parking, CCTV, Fire Safety NOC"),
      sel("operationalStatus", "Running / vacant status", OPT_BIZ_STATUS),
      num("monthlyIncome", "Monthly income / yield (₹)"),
      sel("propertyStatus", "Property status", OPT_PROP_STATUS),
      sel("position", "Position & visibility", OPT_POS_CAFE),
      sel("customerParking", "Parking", OPT_CUSTOMER_PARKING),
      sel("titleStatus", "Bank loan / title", OPT_TITLE),
      yesNo("bankLoan", "Bank loan available"),
      num("areaGaj", "Area in gaj (if not in sqft)", "gaj"),
    ],
    amenityPattern: COMMERCIAL_AMENITIES,
    otherRooms: false,
  },
  COMMERCIAL: {
    type: "COMMERCIAL",
    label: "Commercial",
    fields: ["commercialSubtype", "areaSqft", "carpetAreaSqft", "floorNumber", "totalFloors", "furnishing", "societyName", "maintenanceCharges", "securityDeposit"],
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

const OLD_SHOP_USE: Record<string, string> = { RETAIL: "Retail / showroom", GROCERY: "Grocery", BANK: "ATM", CLINIC: "Clinic", SALON: "Salon", OTHER: "Other" };

/** Cleans the type-specific extras: only the keys this type defines, with numbers, yes/no and options validated. */
export function cleanTypeDetails(spec: TypeSpec, raw: unknown): Record<string, string | number | boolean> | null {
  if (!raw || typeof raw !== "object") return null;
  let src = raw as Record<string, unknown>;
  // A listing saved with the old "Construction status" keeps it as the property status.
  if (!src.propertyStatus && src.constructionStatus && spec.extras.some((e) => e.key === "propertyStatus")) {
    src = { ...src, propertyStatus: LEGACY_STATUS[String(src.constructionStatus)] };
  }
  const out: Record<string, string | number | boolean> = {};
  for (const f of spec.extras) {
    const v = src[f.key];
    if (v === undefined || v === null || v === "") continue;
    if (f.kind === "number") {
      // "Office cabin" was a yes / no switch before it became a count: an old "yes" is one cabin, an old "no" is nothing.
      if (f.key === "officeCabin" && (v === false || v === "off")) continue;
      const n = f.key === "officeCabin" && (v === true || v === "on") ? 1 : Number(v);
      if (Number.isFinite(n) && n >= 0) out[f.key] = n;
    } else if (f.kind === "bool") {
      if (v === true || v === "true" || v === "on" || v === "yes") out[f.key] = true;
      else if (v === false || v === "false" || v === "off" || v === "no") out[f.key] = false;
    } else if (f.kind === "select") {
      // Parking used to be typed by hand: keep what was saved until one of the options is picked.
      if (f.key === "customerParking" || f.options?.some((o) => o.value === String(v))) out[f.key] = String(v).slice(0, 120);
    } else {
      // "Shop for use" was a drop-down before: show its saved codes as words.
      const t = ((f.key === "shopUse" && OLD_SHOP_USE[String(v)]) || String(v)).trim().slice(0, f.long ? 500 : 120);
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
  // Something being sold has no lease tenure or rent / lease choice, even if the form still held one from before "Rent" was switched to "Sale".
  if ((input as { listingType?: unknown }).listingType === "SALE") {
    delete details?.leaseTenure;
    if (type !== "PLOT") delete details?.transactionType; // a plot for sale does ask Sale / Long-term lease
  }
  out.typeDetails = details;
  // The converter's own entry wins when the form did not also send the derived values (an older app, for example).
  const convSqft = sqftOfArea(details?.areaValue, details?.areaUnit);
  if (convSqft && details) {
    if (!out.areaSqft && spec.fields.includes("areaSqft")) out.areaSqft = Math.round(convSqft);
    if (details.areaGaj === undefined && spec.extras.some((e) => e.key === "areaGaj")) details.areaGaj = Math.round((convSqft / 9) * 100) / 100;
    if (details.landBigha === undefined && spec.extras.some((e) => e.key === "landBigha")) details.landBigha = areaInUnit(convSqft, "BIGHA_UP");
    if (details.landAcre === undefined && spec.extras.some((e) => e.key === "landAcre")) details.landAcre = areaInUnit(convSqft, "ACRE");
  }
  if (!out.areaSqft && spec.fields.includes("areaSqft") && typeof details?.areaGaj === "number") out.areaSqft = Math.round(details.areaGaj * 9);
  return out as T & { typeDetails: Record<string, string | number | boolean> | null };
}

export type SpecRow = { key: string; label: string; value: string };

/** A readable list of the type-specific details for the listing page. */
export function describeTypeDetails(type: string, details: unknown, commercialSubtype?: string | null): SpecRow[] {
  const spec = specFor(type, commercialSubtype);
  const clean = cleanTypeDetails(spec, details);
  if (!clean) return [];
  const rows: SpecRow[] = [];
  const convSqft = sqftOfArea(clean.areaValue, clean.areaUnit);
  // Rent Out homes that can also run as a PG or an Airbnb: one line, shown only when ticked.
  const alsoUsable = [clean.usableAsPg === true ? "PG" : "", clean.usableAsAirbnb === true ? "Airbnb / short stay" : ""].filter(Boolean);
  if (alsoUsable.length) rows.push({ key: "usableAsPg", label: "Can also be used as", value: alsoUsable.join(" · ") });
  for (const f of spec.extras) {
    const v = clean[f.key];
    if (v === undefined) continue;
    if (f.key === "usableAsPg" || f.key === "usableAsAirbnb") continue;
    // "5 Bigha (UP / MP Pucca) = 1,36,125 sq ft · 15,125 gaj · 3.125 acre" instead of two bare rows.
    if (f.key === "areaUnit") continue;
    if (f.key === "areaValue") {
      if (!convSqft) continue;
      const unit = String(clean.areaUnit);
      const label = AREA_UNIT_OPTIONS.find((o) => o.value === unit)?.label ?? unit;
      const others = ["SQFT", "GAJ", "ACRE", "BIGHA_UP"].filter((u) => u !== unit).map((u) => `${formatArea(areaInUnit(convSqft, u))} ${AREA_UNIT_SHORT[u]}`);
      rows.push({ key: f.key, label: "Area", value: `${formatArea(Number(v))} ${label} = ${others.join(" · ")}` });
      continue;
    }
    let value: string;
    if (f.kind === "bool") value = v ? "Yes" : "No";
    else if (f.kind === "select") value = f.options?.find((o) => o.value === v)?.label ?? String(v);
    else value = f.unit ? `${v} ${f.unit}` : String(v);
    rows.push({ key: f.key, label: f.label, value });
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
 * show them through sectionedSpecRows.
 */
export function buildSpecRows(type: string, row: StdValues & Record<string, unknown>): SpecRow[] {
  const spec = specFor(type, row.commercialSubtype);
  const rows: SpecRow[] = [];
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
    rows.push({ key: f, label, value });
  }
  // Sale listings saved earlier may still carry rental-only details: do not show them.
  rows.push(...describeTypeDetails(type, row.typeDetails, row.commercialSubtype).filter((r) => !(row.listingType === "SALE" && (r.label === "Lease tenure" || (r.label === "Transaction type" && type !== "PLOT")))));
  return rows;
}

export const SPEC_SECTIONS = { basic: "Basic specs", details: "Property details", amenities: "Infrastructure & amenities" } as const;

// The client's order for the listing page. A detail named nowhere here goes to the end of "Property details".
const SECTION_KEYS: [string, string[]][] = [
  [SPEC_SECTIONS.basic, [
    "societyName", "bedrooms", "bathrooms", "carpetAreaSqft",
    "commercialSubtype", "pgSharing", "pgGender", "areaSqft", "areaValue", "areaGaj", "landAreaSqft", "landBigha", "landAcre",
  ]],
  [SPEC_SECTIONS.details, [
    "floorLevel", "floorNumber", "totalFloors", "numberOfFloors", "furnishing", "facingDirection", "securityDeposit", "position", "pinCode",
    "balconies", "studyRoom", "topFloor", "gasPipeline",
  ]],
  [SPEC_SECTIONS.amenities, [
    "bankLoan", "titleStatus", "fireNoc", "openParking", "parkingType", "customerParking", "parkingSpaces", "officeCabin", "cabins", "managerCabins",
    "directorCabins", "pantry", "pantryType", "waterConnection", "waterSupply", "tubewell", "commercialElectricity", "electricity", "powerBackup",
    "generator", "security24x7", "securityGuard", "cctv",
    "gatedCommunity", "liftAvailable", "gym", "swimmingPool", "clubhouse", "park", "kidsPlayZone", "greenLawn", "jacuzzi", "ac", "geyser", "wifi",
    "roWater", "washingMachine", "washroom", "washroomType", "facilities",
  ]],
];

/** The rows of buildSpecRows for the listing page: each under its section, in the client's order. */
export function sectionedSpecRows(type: string, row: StdValues & Record<string, unknown>): (SpecRow & { section: string })[] {
  const rows = buildSpecRows(type, row);
  const named = new Set(SECTION_KEYS.flatMap(([, keys]) => keys));
  return SECTION_KEYS.flatMap(([section, keys]) => [
    ...keys.flatMap((key) => rows.filter((r) => r.key === key)),
    ...(section === SPEC_SECTIONS.details ? rows.filter((r) => !named.has(r.key)) : []),
  ].map((r) => ({ ...r, section })));
}

/** Types whose size is also entered / shown in gaj (1 gaj = 9 sq ft). */
export const showsGaj = (type: string) => ["WAREHOUSE", "SHOP", "PLOT", "FARM_HOUSE", "INDEPENDENT_HOUSE", "VILLA", "COMMERCIAL_PLOT", "BUSINESS_SETUP"].includes(type);
export const gajOfSqft = (sqft: string) => (Number(sqft) > 0 ? String(Math.round((Number(sqft) / 9) * 100) / 100) : "");
export const sqftOfGaj = (gaj: string) => (Number(gaj) > 0 ? String(Math.round(Number(gaj) * 9)) : "");

/** Land is measured in bigha or acre: 1 acre = 1.6 bigha (the usual pucca bigha of UP / Haryana). */
export const BIGHA_PER_ACRE = 1.6;
const trimNum = (n: number) => String(Math.round(n * 100) / 100);
export const acreOfBigha = (bigha: string) => (Number(bigha) > 0 ? trimNum(Number(bigha) / BIGHA_PER_ACRE) : "");
export const bighaOfAcre = (acre: string) => (Number(acre) > 0 ? trimNum(Number(acre) * BIGHA_PER_ACRE) : "");

/**
 * The multi-unit area converter for plots, commercial plots, land and warehouses: the area is entered in whatever
 * unit the seller uses (labelled with the states that use it) and stored as typeDetails.areaValue + areaUnit, while
 * areaSqft / areaGaj / landBigha / landAcre are filled from it so search and sorting keep working.
 * Mirrored in mobile/lib/core/utils/area_units.dart: keep the factors identical.
 */
export const AREA_UNIT_OPTIONS = OPT_AREA_UNIT;
export const AREA_UNIT_SQFT: Record<string, number> = {
  SQFT: 1,
  GAJ: 9,
  SQM: 10.7639,
  ACRE: 43560,
  HECTARE: 107639.1,
  GUNTHA: 1089,
  CENT: 435.6,
  GROUND: 2400,
  BIGHA_UP: 43560 / BIGHA_PER_ACRE, // 27,225 sq ft: the same pucca bigha as the Bigha = Acre boxes
  BIGHA_WB: 14400,
  KANAL: 5445,
  MARLA: 272.25,
  KATTHA: 43560 / BIGHA_PER_ACRE / 20, // 1/20 of a pucca bigha
};
/** Short names for the converted results. */
export const AREA_UNIT_SHORT: Record<string, string> = {
  SQFT: "sq ft", GAJ: "gaj", SQM: "sq m", ACRE: "acre", HECTARE: "hectare", GUNTHA: "guntha", CENT: "cent", GROUND: "ground",
  BIGHA_UP: "bigha (UP/MP)", BIGHA_WB: "bigha (WB/Bihar)", KANAL: "kanal", MARLA: "marla", KATTHA: "kattha",
};
export const usesAreaConverter = (type: string) => ["PLOT", "COMMERCIAL_PLOT", "LAND", "WAREHOUSE"].includes(type);
/** Square feet in `value` of `unit`, or null when either is missing. */
export function sqftOfArea(value: unknown, unit: unknown): number | null {
  const n = Number(value);
  const f = AREA_UNIT_SQFT[String(unit)];
  return Number.isFinite(n) && n > 0 && f ? n * f : null;
}
/** `sqft` expressed in `unit`, rounded for display (4 significant places for big units). */
export function areaInUnit(sqft: number, unit: string): number {
  const v = sqft / (AREA_UNIT_SQFT[unit] ?? 1);
  return v >= 100 ? Math.round(v * 100) / 100 : Math.round(v * 10000) / 10000;
}
/** Property status (Buy and Sell): homes and commercial units. Kept in typeDetails.propertyStatus. */
export const PROPERTY_STATUS_OPTIONS = OPT_PROP_STATUS;
export const usesPropertyStatus = (type: string | null | undefined) =>
  ["APARTMENT", "BUILDER_FLOOR", "INDEPENDENT_HOUSE", "VILLA", "FARM_HOUSE", "PENTHOUSE", "DUPLEX", "CAFE_RESTAURANT", "OFFICE", "SHOP"].includes(type ?? "");
/** The old "Construction status" values, read as a property status. */
const LEGACY_STATUS: Record<string, string> = { READY: "READY_TO_MOVE", UNDER_CONSTRUCTION: "UNDER_CONSTRUCTION", RESALE: "READY_TO_MOVE", NEW_BUILT: "READY_TO_MOVE" };
/** READY_TO_MOVE / UNDER_CONSTRUCTION / NEW_LAUNCH from a listing's typeDetails, or null. */
export function propertyStatusOf(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const d = details as Record<string, unknown>;
  const v = d.propertyStatus ?? (d.constructionStatus ? LEGACY_STATUS[String(d.constructionStatus)] : undefined);
  return typeof v === "string" && OPT_PROP_STATUS.some((o) => o.value === v) ? v : null;
}

export const formatArea = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 4 });
