/// What a listing form must ask for, per property type. Mirrors src/lib/propertyTypeSpec.ts on the server
/// (the server also clears any field that does not belong to the type, so a mismatch can never save wrong data).
///
/// A flat asks for bedrooms and floor, a PG for gender / sharing / meals, a plot for its dimensions and road
/// width, a warehouse for clear height and loading docks.
library;

class FieldOption {
  const FieldOption(this.value, this.label);
  final String value;
  final String label;
}

enum ExtraKind { number, text, select, boolean }

class ExtraField {
  const ExtraField(this.key, this.label, this.kind, {this.options = const [], this.unit, this.placeholder, this.long = false});
  final String key;
  final String label;
  final ExtraKind kind;
  final List<FieldOption> options;
  final String? unit;
  final String? placeholder;

  /// A bigger, multi-line text box.
  final bool long;
}

class TypeSpec {
  const TypeSpec({
    required this.type,
    required this.label,
    required this.fields,
    this.labels = const {},
    this.required = const [],
    this.furnishingOptions = _furnishedHome,
    this.extras = const [],
    this.otherRooms = false,
  });

  final String type;
  final String label;

  /// Standard fields to show, in order (these are real columns on the server).
  final List<String> fields;
  final Map<String, String> labels;
  final List<String> required;
  final List<FieldOption> furnishingOptions;

  /// Type-specific extras, saved in the listing's `typeDetails`.
  final List<ExtraField> extras;
  final bool otherRooms;
}

const _furnishedHome = [
  FieldOption('FURNISHED', 'Fully furnished'),
  FieldOption('SEMI_FURNISHED', 'Semi-furnished'),
  FieldOption('UNFURNISHED', 'Unfurnished'),
];
const _furnishedLuxury = [..._furnishedHome, FieldOption('LUXURY', 'Designer / luxury interior')];
const _furnishedCommercial = [
  FieldOption('FURNISHED', 'Fully fitted & furnished'),
  FieldOption('SEMI_FURNISHED', 'Semi-furnished'),
  FieldOption('UNFURNISHED', 'Unfurnished'),
  FieldOption('WARM_SHELL', 'Warm shell'),
  FieldOption('BARE_SHELL', 'Bare shell'),
];
const pgGenderOptions = [
  FieldOption('MALE', 'Boys only'),
  FieldOption('FEMALE', 'Girls only'),
  FieldOption('UNISEX', 'Co-living / unisex'),
];
const pgSharingOptions = [
  FieldOption('SINGLE', 'Single private room'),
  FieldOption('DOUBLE', 'Double sharing (2 beds)'),
  FieldOption('TRIPLE', 'Triple sharing (3 beds)'),
  FieldOption('FOUR_PLUS', '4+ multi-sharing'),
];
const commercialSubtypeOptions = [
  FieldOption('OFFICE', 'Office space'),
  FieldOption('SHOP', 'Retail shop / showroom'),
  FieldOption('WAREHOUSE', 'Warehouse / godown'),
];
const facingOptions = [
  FieldOption('EAST', 'East'),
  FieldOption('WEST', 'West'),
  FieldOption('NORTH', 'North'),
  FieldOption('SOUTH', 'South'),
  FieldOption('NORTH_EAST', 'North-East'),
  FieldOption('NORTH_WEST', 'North-West'),
  FieldOption('SOUTH_EAST', 'South-East'),
  FieldOption('SOUTH_WEST', 'South-West'),
];

ExtraField _bool(String key, String label) => ExtraField(key, label, ExtraKind.boolean);
ExtraField _num(String key, String label, {String? unit, String? hint}) => ExtraField(key, label, ExtraKind.number, unit: unit, placeholder: hint);
ExtraField _sel(String key, String label, List<FieldOption> options) => ExtraField(key, label, ExtraKind.select, options: options);

const _optBizStatus = [FieldOption('RUNNING', 'Running'), FieldOption('VACANT', 'Vacant'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('BARE_SHELL', 'Bare shell')];
const _optParkType = [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')];
const _optParkBo = [FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')];
const _optView = [FieldOption('PARK', 'Park view'), FieldOption('GOLF', 'Golf course view'), FieldOption('CITY', 'City skyline view'), FieldOption('POOL', 'Pool view'), FieldOption('NONE', 'None')];
const _optTitle = [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')];
const _optPropStatus = [FieldOption('READY_TO_MOVE', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('NEW_LAUNCH', 'New launch')];
const _optWater = [FieldOption('MUNICIPAL', 'Municipal / authority'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')];
const _optKitchen = [FieldOption('SEMI_FURNISHED', 'Semi-furnished'), FieldOption('FURNISHED', 'Furnished'), FieldOption('MODULAR', 'Modular kitchen')];
const _optPantry = [FieldOption('COVERED', 'Covered'), FieldOption('UNCOVERED', 'Uncovered')];
const _optWashroom = [FieldOption('PRIVATE', 'Private'), FieldOption('COMMON', 'Common')];
const _optEntrance = [FieldOption('SHUTTER', 'Rolling shutter'), FieldOption('GLASS', 'Toughened glass front'), FieldOption('BOTH', 'Both')];
const _optFloorLevel = [FieldOption('LOWER_GROUND', 'Lower ground (basement)'), FieldOption('GROUND', 'Ground floor'), FieldOption('FIRST', '1st floor'), FieldOption('UPPER', 'Food court / upper floor')];
const _optFloorLevelWh = [FieldOption('LOWER_GROUND', 'Lower ground (basement)'), FieldOption('GROUND', 'Ground floor'), FieldOption('FIRST', '1st floor'), FieldOption('UPPER', 'Upper floor')];
const _optPosShop = [FieldOption('MAIN_ROAD', 'Main-road facing'), FieldOption('CORNER', 'Corner shop (2 sides open)'), FieldOption('INNER', 'Inner corridor shop / basement')];
const _optPosCafe = [FieldOption('MAIN_ROAD', 'Main-road facing'), FieldOption('CORNER', 'Corner (2 sides open)'), FieldOption('PLAZA', 'Plaza / courtyard facing'), FieldOption('MALL_UNIT', 'Indoor mall unit')];
const _optTxLease = [FieldOption('SALE', 'Sale'), FieldOption('LEASE', 'Long-term lease')];
const _optTxRent = [FieldOption('RENT', 'Rent'), FieldOption('LEASE', 'Lease')];
const _optTxWh = [FieldOption('RENT', 'Rent'), FieldOption('LEASE', 'Lease'), FieldOption('SALE', 'Outright sale')];
const _optLandType = [FieldOption('RESIDENTIAL', 'Residential land'), FieldOption('COMMERCIAL', 'Commercial land'), FieldOption('INDUSTRIAL', 'Industrial land'), FieldOption('INSTITUTIONAL', 'Institutional land'), FieldOption('AGRICULTURAL', 'Agricultural land')];
const _optPlotType = [FieldOption('RESIDENTIAL', 'Residential plot'), FieldOption('COMMERCIAL', 'Commercial plot'), FieldOption('INDUSTRIAL', 'Industrial plot'), FieldOption('INSTITUTIONAL', 'Institutional plot'), FieldOption('AGRICULTURAL', 'Agricultural plot')];
const _optOwnership = [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LEASEHOLD', 'Leasehold (authority allotted)')];
const _optTenure = [FieldOption('11M', '11 months'), FieldOption('1Y', '1 year'), FieldOption('3Y', '3 years'), FieldOption('5Y', '5 years'), FieldOption('9Y', '9 years'), FieldOption('15Y', '15 years'), FieldOption('30Y', '30 years'), FieldOption('99Y', '99 years')];
const _optLandUnit = [FieldOption('BIGHA', 'Bigha'), FieldOption('ACRE', 'Acre')];
const _optAreaUnit = [FieldOption('SQFT', 'Sq. Ft. (Square Feet)'), FieldOption('GAJ', 'Gaj (Sq. Yards)'), FieldOption('SQM', 'Sq. Meters (sq.m)'), FieldOption('ACRE', 'Acre'), FieldOption('HECTARE', 'Hectare'), FieldOption('GUNTHA', 'Guntha (MH / KA / TS)'), FieldOption('CENT', 'Cent (KL / TN / KA)'), FieldOption('GROUND', 'Ground (Tamil Nadu)'), FieldOption('BIGHA_UP', 'Bigha (UP / MP Pucca)'), FieldOption('BIGHA_WB', 'Bigha (WB / Bihar)'), FieldOption('KANAL', 'Kanal (Punjab / HR)'), FieldOption('MARLA', 'Marla (North India)'), FieldOption('KATTHA', 'Kattha / Biswa')];
const _optTenants = [FieldOption('STUDENTS', 'Students'), FieldOption('PROFESSIONALS', 'Working professionals'), FieldOption('BOTH', 'Both')];
const _optMeal = [FieldOption('BREAKFAST_DINNER', 'Breakfast + dinner'), FieldOption('BREAKFAST_LUNCH_DINNER', 'Breakfast + lunch + dinner (3 times)')];
const _optRoomac = [FieldOption('AC', 'AC'), FieldOption('NON_AC', 'Non-AC')];
const _optShopType = [FieldOption('MARKET', 'Market shop'), FieldOption('COMPLEX', 'Society / commercial complex shop'), FieldOption('MALL', 'Mall retail shop')];
const _optWhUse = [FieldOption('ECOMMERCE', 'E-commerce Fulfillment / Dark Store'), FieldOption('QUICK_COMMERCE', 'Quick-commerce Delivery Hub'), FieldOption('RETAIL', 'Retail Store / Supermarket'), FieldOption('SHOWROOM', 'Showroom / Display Center'), FieldOption('GROCERY', 'Grocery / Kirana Distribution'), FieldOption('FMCG', 'FMCG Distribution & Stocking'), FieldOption('PHARMA', 'Pharma / Medical Storage'), FieldOption('AUTO_EV', 'Auto Parts / EV Service Center'), FieldOption('ELECTRONICS', 'Electronics & Appliances Storage'), FieldOption('HARDWARE', 'Hardware & Building Material'), FieldOption('TILES', 'Tiles and Sanitaryware Warehouse'), FieldOption('GARMENTS', 'Garments / Apparel Stockroom'), FieldOption('FOOD', 'Food Processing / Cloud Kitchen'), FieldOption('PACKAGING', 'Packaging / Printing Unit'), FieldOption('COURIER', 'Courier / Parcel Sorting Hub'), FieldOption('PAINTS_CHEM', 'Paints & Chemicals Storage'), FieldOption('FURNITURE', 'Furniture & Home Decor'), FieldOption('FITNESS', 'Gym / Fitness Studio / Sports Arena'), FieldOption('EVENTS', 'Banquet / Event Setup Storage'), FieldOption('MANUFACTURING', 'Light Manufacturing / Workshop'), FieldOption('GENERAL', 'General Storage / Other Commercial'), FieldOption('OTHER', 'Custom / Other')];
const _optCustomerParking = [FieldOption('OPEN', 'Open Parking'), FieldOption('RESERVED', 'Reserved / Personal Parking'), FieldOption('COVERED', 'Covered / Basement Parking'), FieldOption('VALET', 'Valet Parking'), FieldOption('SHARED', 'Shared / Common Parking'), FieldOption('NONE', 'No Parking')];
const _optSpace = [FieldOption('FINE_DINE', 'Fine dine'), FieldOption('CASUAL', 'Casual dine restaurant'), FieldOption('LOUNGE_BAR', 'Lounge / bar'), FieldOption('ROOFTOP', 'Rooftop / terrace dining')];
const _optLoctype = [FieldOption('HIGH_STREET', 'High-street market'), FieldOption('PLAZA', 'Society commercial plaza / ground floor'), FieldOption('MALL', 'Mall / food court'), FieldOption('INDEPENDENT', 'Independent building')];
const _optWhFormat = [FieldOption('PEB', 'PEB Shed (Pre-engineered building)'), FieldOption('RCC', 'RCC Godown / Building'), FieldOption('SHED', 'Covered Shed (Tin / Sheet Roof)'), FieldOption('OPEN_YARD', 'Open Yard / Fenced Land'), FieldOption('COLD', 'Cold Storage / Temperature-Controlled'), FieldOption('LOGISTICS', 'Logistics Park Unit'), FieldOption('BONDED', 'Bonded Warehouse (Import / Export)'), FieldOption('BASEMENT', 'Basement / Ground Floor Hall'), FieldOption('AGRO', 'Agro / Silo Structure'), FieldOption('CHEMICAL', 'Chemical / Hazmat Approved Structure'), FieldOption('OTHER', 'Custom / Other')];
const _optPlotFormat = [FieldOption('AUTHORITY', 'Authority sector commercial plot'), FieldOption('HIGH_STREET', 'High-street market plot'), FieldOption('MALL', 'Mall / complex plot'), FieldOption('MIXED', 'Mixed-use commercial plot')];

ExtraField _cnt(String key, String label, int max) => ExtraField(key, label, ExtraKind.select, options: [for (var i = 1; i <= max; i++) FieldOption('$i', '$i')]);
ExtraField _long(String key, String label, String hint) => ExtraField(key, label, ExtraKind.text, placeholder: hint, long: true);
ExtraField _txt(String key, String label, [String? hint]) => ExtraField(key, label, ExtraKind.text, placeholder: hint);

/// Fields follow the client's per-type field list (tools/gen_type_specs.py generates this block and the TypeScript mirror).
final Map<String, TypeSpec> typeSpecs = {
  'APARTMENT': TypeSpec(
    type: 'APARTMENT',
    label: 'Flat / apartment',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'totalFloors': 'Total floors in the building', 'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Floor number (ground = 0)'},
    required: const ['bedrooms', 'areaSqft'],
    furnishingOptions: _furnishedLuxury,
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _cnt('balconies', 'Balconies', 5),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('topFloor', 'Top floor'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('powerBackup', 'Power backup'),
      _cnt('parkingSpaces', 'Car parking slots', 3),
      _sel('parkingType', 'Car parking', _optParkBo),
      _sel('viewType', 'View', _optView),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
      _bool('gatedCommunity', 'Gated entry'),
    ],
  ),
  'BUILDER_FLOOR': TypeSpec(
    type: 'BUILDER_FLOOR',
    label: 'Builder apartment',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'totalFloors': 'Total floors in the building', 'areaSqft': 'Flat built-up area (sqft)', 'floorNumber': 'Floor number (ground = 0)'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _cnt('balconies', 'Balconies', 3),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _sel('waterSupply', 'Water supply', _optWater),
      _bool('separateMeter', 'Separate electricity meter'),
      _bool('securityGuard', 'Security guard'),
      _bool('cctv', 'CCTV'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('generator', 'Electricity generator'),
      _bool('security24x7', 'Security 24x7'),
      _bool('powerBackup', 'Power backup'),
      _sel('parkingType', 'Car parking', _optParkType),
    ],
  ),
  'INDEPENDENT_HOUSE': TypeSpec(
    type: 'INDEPENDENT_HOUSE',
    label: 'House',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'areaSqft': 'Area (sqft)', 'totalFloors': 'Total floors'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _sel('kitchenType', 'Kitchen', _optKitchen),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
    ],
  ),
  'VILLA': TypeSpec(
    type: 'VILLA',
    label: 'Villa',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'areaSqft': 'Built-up / super built-up area (sqft)', 'carpetAreaSqft': 'Carpet area (sqft)', 'totalFloors': 'Floors in the villa'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('basement', 'Basement'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
      _bool('gatedCommunity', 'Gated entry'),
      _bool('powerBackup', 'Power backup'),
      _sel('waterSupply', 'Water supply', _optWater),
      _sel('parkingType', 'Car parking', _optParkType),
    ],
  ),
  'FARM_HOUSE': TypeSpec(
    type: 'FARM_HOUSE',
    label: 'Farm house',
    fields: const ['societyName', 'areaSqft', 'carpetAreaSqft', 'bedrooms', 'bathrooms', 'furnishing', 'facingDirection', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'areaSqft': 'Super built-up area (sqft)'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _bool('greenLawn', 'Open green park / lawn area'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('security24x7', '24x7 security'),
      _bool('powerBackup', 'Power backup'),
      _sel('waterSupply', 'Water supply', _optWater),
      _sel('parkingType', 'Car parking', _optParkType),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('kidsPlayZone', 'Kids play zone'),
      _num('parkingSpaces', 'Parking capacity (cars)'),
    ],
  ),
  'PENTHOUSE': TypeSpec(
    type: 'PENTHOUSE',
    label: 'Penthouse',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'areaSqft': 'Size (sqft) / super built-up area'},
    required: const ['bedrooms', 'areaSqft'],
    furnishingOptions: _furnishedLuxury,
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _cnt('balconies', 'Balconies', 5),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('openRoofTerrace', 'Open roof terrace'),
      _bool('privateTerrace', 'Private open roof terrace'),
      _bool('jacuzzi', 'Jacuzzi'),
      _bool('powerBackup', 'Power backup'),
      _cnt('parkingSpaces', 'Car parking slots', 3),
      _sel('parkingType', 'Car parking', _optParkBo),
      _sel('viewType', 'View', _optView),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
      _bool('gatedCommunity', 'Gated entry'),
    ],
  ),
  'DUPLEX': TypeSpec(
    type: 'DUPLEX',
    label: 'Duplex',
    fields: const ['societyName', 'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Society / tower name', 'areaSqft': 'Size (sqft) / super built-up area', 'totalFloors': 'Floor number'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _bool('usableAsPg', 'Can also be used as PG'),
      _bool('usableAsAirbnb', 'Can also be used as Airbnb / short stay'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _txt('pinCode', 'Pin code', '6-digit pin code'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('basement', 'Basement'),
      _bool('powerBackup', 'Power backup'),
      _sel('parkingType', 'Car parking', _optParkType),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
      _bool('gatedCommunity', 'Gated entry'),
    ],
  ),
  'PG': TypeSpec(
    type: 'PG',
    label: 'PG / co-living',
    fields: const ['societyName', 'pgSharing', 'pgGender', 'foodIncluded', 'floorNumber', 'totalFloors', 'securityDeposit'],
    labels: const {'totalFloors': 'Total floors in the building', 'societyName': 'Builder apartment / society name', 'floorNumber': 'Floor number (ground = 0)'},
    required: const ['pgGender', 'pgSharing'],
    extras: [
      _sel('washroomType', 'Washroom type', _optWashroom),
      _sel('preferredTenants', 'Preferred tenants', _optTenants),
      _sel('mealPlan', 'Meal plan', _optMeal),
      _bool('bed', 'Bed with mattress'),
      _bool('wardrobe', 'Personal almirah / wardrobe'),
      _bool('studyTable', 'Study table & chair'),
      _sel('roomType', 'Rooms', _optRoomac),
      _bool('wifi', 'Wi-Fi / high-speed internet'),
      _bool('geyser', 'Geyser'),
      _bool('roWater', 'RO drinking water'),
      _bool('powerBackup', 'Power backup'),
      _bool('washingMachine', 'Washing machine'),
      _sel('parkingType', 'Car parking', _optParkBo),
    ],
  ),
  'PLOT': TypeSpec(
    type: 'PLOT',
    label: 'Plot',
    fields: const ['areaSqft', 'facingDirection', 'securityDeposit'],
    labels: const {'areaSqft': 'Total plot area'},
    required: const ['areaSqft'],
    extras: [
      _sel('plotType', 'Plot type', _optPlotType),
      _sel('transactionType', 'Transaction type', _optTxLease),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('areaValue', 'Area as listed'),
      _sel('areaUnit', 'Area unit', _optAreaUnit),
      _bool('boundaryWall', 'Boundary wall'),
      _bool('electricity', 'Electricity connection'),
      _sel('ownershipType', 'Ownership & approval', _optOwnership),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'LAND': TypeSpec(
    type: 'LAND',
    label: 'Land / Commercial Land',
    fields: const ['facingDirection', 'securityDeposit'],
    required: const [],
    extras: [
      _sel('plotType', 'Land type', _optLandType),
      _sel('transactionType', 'Transaction type', _optTxLease),
      _num('landBigha', 'Land area in bigha', unit: 'bigha'),
      _num('landAcre', 'Land area in acre', unit: 'acre'),
      _num('areaValue', 'Area as listed'),
      _sel('areaUnit', 'Area unit', _optAreaUnit),
      _bool('tubewell', 'Water source (tubewell)'),
      _bool('electricity', 'Electricity connection'),
      _bool('boundaryWall', 'Boundary wall'),
      _sel('ownershipType', 'Title & approval', _optOwnership),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('leaseStatus', 'Lease status (on lease)'),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'COMMERCIAL_PLOT': TypeSpec(
    type: 'COMMERCIAL_PLOT',
    label: 'Commercial plot',
    fields: const ['areaSqft', 'facingDirection', 'securityDeposit'],
    labels: const {'societyName': 'Sector / colony / village belt', 'areaSqft': 'Total plot area'},
    required: const ['areaSqft'],
    extras: [
      _sel('plotFormat', 'Plot format', _optPlotFormat),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('areaValue', 'Area as listed'),
      _sel('areaUnit', 'Area unit', _optAreaUnit),
      _bool('boundaryWall', 'Boundary wall'),
      _sel('ownershipType', 'Title & approval', _optOwnership),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('leaseStatus', 'Lease status (on lease)'),
      _bool('waterConnection', 'Water source'),
      _sel('transactionType', 'Transaction type', _optTxLease),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'OFFICE': TypeSpec(
    type: 'OFFICE',
    label: 'Office space',
    fields: const ['floorNumber', 'totalFloors', 'areaSqft', 'carpetAreaSqft', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'totalFloors': 'Total floors in the building', 'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Number of floors'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _num('cabins', 'Cabins', hint: 'e.g. 1/2/3/4/5'),
      _num('seats', 'Work stations', hint: 'e.g. 1/2/3/4/5'),
      _num('directorCabins', 'Director cabins', hint: 'e.g. 1/2/3/4/5'),
      _num('managerCabins', 'Manager cabins', hint: 'e.g. 1/2/3/4/5'),
      _num('conferenceRooms', 'Conference rooms', hint: 'e.g. 1/2/3/4/5'),
      _num('meetingRooms', 'Meeting rooms', hint: 'e.g. 1/2/3/4/5'),
      _bool('reception', 'Reception'),
      _bool('waitingArea', 'Waiting area'),
      _sel('pantryType', 'Pantry', _optPantry),
      _sel('washroomType', 'Washrooms', _optWashroom),
      _bool('powerBackup', 'Power backup'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('ac', 'AC'),
      _bool('bankLoan', 'Bank loan available'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'SHOP': TypeSpec(
    type: 'SHOP',
    label: 'Shop / showroom',
    fields: const ['societyName', 'areaSqft', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'societyName': 'Belt name (sector / colony / village)', 'areaSqft': 'Super built-up area'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _sel('shopType', 'Shop title', _optShopType),
      _sel('floorLevel', 'Floor level', _optFloorLevel),
      _num('numberOfFloors', 'Number of floors', hint: 'Floor number (e.g. 1/2/3/4/5)'),
      _sel('position', 'Position', _optPosShop),
      _sel('entranceType', 'Entrance type', _optEntrance),
      _sel('washroomType', 'Washroom', _optWashroom),
      _bool('waterConnection', 'Water connection'),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('powerBackup', 'Power load & backup'),
      _txt('shopUse', 'Shop for use', 'e.g. Grocery / ATM / Clinic / Salon'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('bankLoan', 'Bank loan available'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('fireNoc', 'Fire NOC'),
      _sel('transactionType', 'Transaction type', _optTxRent),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'CAFE_RESTAURANT': TypeSpec(
    type: 'CAFE_RESTAURANT',
    label: 'Cafe / restaurant',
    fields: const ['areaSqft', 'carpetAreaSqft', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Super built-up area (sqft)'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _sel('spaceFormat', 'Space format', _optSpace),
      _sel('locationType', 'Location type', _optLoctype),
      _sel('position', 'Position & visibility', _optPosCafe),
      _sel('floorLevel', 'Floor level', _optFloorLevel),
      _num('numberOfFloors', 'Number of floors', hint: 'Floor number (e.g. 1/2/3/4/5)'),
      _num('seatingAreaSqft', 'Seating area', unit: 'sqft'),
      _num('kitchenAreaSqft', 'Kitchen area', unit: 'sqft'),
      _num('chairs', 'Seating capacity: number of chairs'),
      _num('tables', 'Number of tables'),
      _bool('outdoorSeating', 'Outdoor / open seating (courtyard, sit-out, balcony, rooftop)'),
      _bool('furniture', 'Furniture'),
      _bool('counter', 'Counter'),
      _bool('lighting', 'Lighting'),
      _bool('ac', 'AC installed'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('bankLoan', 'Bank loan available'),
      _sel('entranceType', 'Entrance type', _optEntrance),
      _sel('washroomType', 'Washroom', _optWashroom),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('powerBackup', 'Power load & backup'),
      _bool('cctv', 'CCTV'),
      _bool('fireNoc', 'Fire NOC'),
      _bool('security24x7', '24x7 security'),
      _sel('transactionType', 'Transaction type', _optTxRent),
      _bool('waterConnection', 'Water supply'),
      _sel('customerParking', 'Parking', _optCustomerParking),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'WAREHOUSE': TypeSpec(
    type: 'WAREHOUSE',
    label: 'Warehouse / godown',
    fields: const ['areaSqft', 'facingDirection', 'securityDeposit'],
    labels: const {'areaSqft': 'Covered shed / built-up area'},
    required: const ['areaSqft'],
    extras: [
      _sel('warehouseFormat', 'Warehouse format', _optWhFormat),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('areaValue', 'Area as listed'),
      _sel('areaUnit', 'Area unit', _optAreaUnit),
      _num('landAreaSqft', 'Total land area', unit: 'sqft'),
      _bool('rollingShutter', 'Shutters / entry gates (rolling shutters)'),
      _bool('openParking', 'Open parking'),
      _bool('fireNoc', 'Fire NOC'),
      _sel('transactionType', 'Transaction type', _optTxWh),
      _sel('floorLevel', 'Floor level', _optFloorLevelWh),
      _num('numberOfFloors', 'Number of floors', hint: 'Floor number (e.g. 1/2/3/4/5)'),
      _sel('position', 'Position', _optPosShop),
      _bool('washroom', 'Washroom'),
      _bool('waterConnection', 'Water connection'),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('powerBackup', 'Power load & backup'),
      _sel('shopUse', 'For use', _optWhUse),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _num('officeCabin', 'Office cabin', hint: 'e.g. 1/2/3/4/5'),
      _bool('pantry', 'Pantry'),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('bankLoan', 'Bank loan available'),
      _sel('leaseTenure', 'Lease tenure', _optTenure),
    ],
  ),
  'BUSINESS_SETUP': TypeSpec(
    type: 'BUSINESS_SETUP',
    label: 'Commercial Properties',
    fields: const ['societyName', 'areaSqft', 'facingDirection', 'securityDeposit'],
    labels: const {'societyName': 'Property name', 'areaSqft': 'Total area'},
    required: const ['areaSqft'],
    extras: [
      _long('businessType', 'Business type', 'Hotel / Paying Guest, School / College / Institute, Banquet Hall / Event Venue, Hospital, Petrol Pump, Gym, etc.'),
      _long('capacity', 'Capacity', 'Rooms, Baths, Seats, Dispensing Units or Sq. Ft. (e.g. 20 Rooms, 4 Baths)'),
      _long('facilities', 'Facilities & Amenities', 'AC, Attached Washrooms, Wi-Fi, Power Backup, Lift, Parking, CCTV, Fire Safety NOC'),
      _sel('operationalStatus', 'Running / vacant status', _optBizStatus),
      _num('monthlyIncome', 'Monthly income / yield (₹)'),
      _sel('propertyStatus', 'Property status', _optPropStatus),
      _sel('position', 'Position & visibility', _optPosCafe),
      _sel('customerParking', 'Parking', _optCustomerParking),
      _sel('titleStatus', 'Bank loan / title', _optTitle),
      _bool('bankLoan', 'Bank loan available'),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
    ],
  ),
};

/// "Commercial" is a category with a sub-type: the sub-type decides the fields (seats and cabins for an
/// office, loading docks for a warehouse).
TypeSpec specFor(String? type, [String? commercialSubtype]) {
  if (type == 'COMMERCIAL') {
    final sub = typeSpecs[commercialSubtype] ?? typeSpecs['OFFICE']!;
    return TypeSpec(
      type: 'COMMERCIAL',
      label: 'Commercial',
      fields: ['commercialSubtype', ...sub.fields],
      labels: sub.labels,
      required: ['commercialSubtype', ...sub.required],
      furnishingOptions: sub.furnishingOptions,
      extras: sub.extras,
    );
  }
  return typeSpecs[type] ?? typeSpecs['APARTMENT']!;
}

/// Human name of a property type for dropdowns (instead of the raw "INDEPENDENT_HOUSE").
String propertyTypeLabel(String type) => type == 'COMMERCIAL' ? 'Commercial (office / shop / warehouse)' : (typeSpecs[type]?.label ?? type);

const _defaultLabels = {
  'bedrooms': 'Bedrooms (BHK)',
  'bathrooms': 'Bathrooms',
  'areaSqft': 'Area (sqft)',
  'carpetAreaSqft': 'Carpet area (sqft)',
  'floorNumber': 'Floor number',
  'totalFloors': 'Total floors',
  'furnishing': 'Furnishing',
  'facingDirection': 'Facing direction',
  'societyName': 'Society / project name',
  'maintenanceCharges': 'Maintenance (₹ / month)',
  'securityDeposit': 'Security deposit (₹)',
  'bachelorFriendly': 'Bachelors allowed',
  'pgGender': 'PG for',
  'pgSharing': 'Sharing type',
  'foodIncluded': 'Meals included',
  'commercialSubtype': 'Commercial type',
};

String fieldLabel(TypeSpec spec, String field) => spec.labels[field] ?? _defaultLabels[field] ?? field;

const numericStdFields = ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'maintenanceCharges', 'securityDeposit'];
const textStdFields = ['furnishing', 'facingDirection', 'societyName', 'pgGender', 'pgSharing', 'commercialSubtype'];

/// Holds what the user typed into the type-specific fields and turns it into the JSON the API expects.
/// Starting over on a type change means nothing typed for a flat leaks into a plot.
class TypeFieldsValues {
  TypeFieldsValues({String type = 'APARTMENT'}) : _type = type;

  String _type;
  final Map<String, String> _values = {};

  String get type => _type;

  void setType(String type) {
    if (type == _type) return;
    _type = type;
    _values.clear();
  }

  String? get(String key) => _values[key];

  void set(String key, String value) {
    if (value.isEmpty) {
      _values.remove(key);
    } else {
      _values[key] = value;
    }
  }

  TypeSpec get spec => specFor(_type, _values['commercialSubtype']);

  /// Starts from what was saved before (the same JSON [toPayload] writes); call it after [setType].
  void fill(Map<String, dynamic> saved) {
    for (final f in [...numericStdFields, ...textStdFields]) {
      if (saved[f] != null) set(f, '${saved[f]}');
    }
    if (saved['foodIncluded'] == true) set('foodIncluded', 'on');
    if (saved['bachelorFriendly'] == false) set('bachelorFriendly', 'off');
    final details = saved['typeDetails'];
    if (details is Map) {
      details.forEach((k, v) {
        if (v != null && v != false) set('td_$k', v == true ? 'on' : '$v');
      });
    }
  }

  /// The JSON fields (standard columns + `typeDetails`) for the chosen type only.
  Map<String, dynamic> toPayload() {
    final s = spec;
    final out = <String, dynamic>{};
    for (final f in s.fields) {
      final v = _values[f];
      if (numericStdFields.contains(f)) {
        final n = int.tryParse(v ?? '');
        if (n != null) out[f] = n;
      } else if (textStdFields.contains(f)) {
        if (f == 'commercialSubtype') {
          out[f] = v ?? 'OFFICE';
        } else if (v != null && v.trim().isNotEmpty) {
          out[f] = v.trim();
        }
      }
    }
    if (s.fields.contains('foodIncluded')) out['foodIncluded'] = _values['foodIncluded'] == 'on';
    if (s.fields.contains('bachelorFriendly')) out['bachelorFriendly'] = _values['bachelorFriendly'] != 'off';
    final details = <String, dynamic>{};
    for (final e in s.extras) {
      final v = _values['td_${e.key}'];
      if (v == null || v.isEmpty) continue;
      switch (e.kind) {
        case ExtraKind.number:
          final n = num.tryParse(v);
          if (n != null) details[e.key] = n;
        case ExtraKind.boolean:
          if (v == 'on') details[e.key] = true;
        case ExtraKind.select:
        case ExtraKind.text:
          details[e.key] = v;
      }
    }
    if (details.isNotEmpty) out['typeDetails'] = details;
    return out;
  }
}
