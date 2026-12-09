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
  const ExtraField(this.key, this.label, this.kind, {this.options = const [], this.unit, this.placeholder});
  final String key;
  final String label;
  final ExtraKind kind;
  final List<FieldOption> options;
  final String? unit;
  final String? placeholder;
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

/// Fields follow the client's "new input box" list (generated alongside src/lib/propertyTypeSpec.ts).
final Map<String, TypeSpec> typeSpecs = {
  'APARTMENT': TypeSpec(
    type: 'APARTMENT',
    label: 'Flat / apartment',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'societyName': 'Society / tower name'},
    required: const ['bedrooms', 'areaSqft'],
    furnishingOptions: _furnishedLuxury,
    extras: [
      _num('balconies', 'Balconies'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('topFloor', 'Top floor'),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('viewType', 'View', const [FieldOption('PARK', 'Park view'), FieldOption('GOLF', 'Golf course view'), FieldOption('CITY', 'City skyline view'), FieldOption('POOL', 'Pool view'), FieldOption('NONE', 'None')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('propertyAge', 'Age of property', const [FieldOption('NEW', 'New / under 1 year'), FieldOption('1_5', '1 – 5 years'), FieldOption('5_10', '5 – 10 years'), FieldOption('10_PLUS', '10+ years')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
    ],
  ),
  'BUILDER_FLOOR': TypeSpec(
    type: 'BUILDER_FLOOR',
    label: 'Builder apartment',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Built-up area (sqft)', 'societyName': 'Society / building name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('balconies', 'Balconies'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('topFloor', 'Top floor'),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('waterSupply', 'Water supply', const [FieldOption('MUNICIPAL', 'Municipal / authority'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('separateMeter', 'Separate electricity meter'),
      _bool('securityGuard', 'Security guard'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('generator', 'Electricity generator'),
    ],
  ),
  'INDEPENDENT_HOUSE': TypeSpec(
    type: 'INDEPENDENT_HOUSE',
    label: 'House',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Built-up area (sqft)', 'floorNumber': 'Floor you are giving (ground = 0)', 'totalFloors': 'Floors in the house'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('plotAreaSqft', 'Plot area', unit: 'sqft'),
      _sel('kitchenType', 'Kitchen', const [FieldOption('SEMI_FURNISHED', 'Semi-furnished'), FieldOption('FURNISHED', 'Furnished'), FieldOption('MODULAR', 'Modular kitchen')]),
      _sel('constructionStatus', 'Construction status', const [FieldOption('READY', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('RESALE', 'Resale'), FieldOption('NEW_BUILT', 'Newly built')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('propertyAge', 'Age of property', const [FieldOption('NEW', 'New / under 1 year'), FieldOption('1_5', '1 – 5 years'), FieldOption('5_10', '5 – 10 years'), FieldOption('10_PLUS', '10+ years')]),
      _sel('waterSupply', 'Water supply', const [FieldOption('MUNICIPAL', 'Municipal / authority'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('separateEntrance', 'Separate entrance'),
    ],
  ),
  'VILLA': TypeSpec(
    type: 'VILLA',
    label: 'Villa',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Built-up / super built-up area (sqft)', 'totalFloors': 'Floors in the villa', 'societyName': 'Township / society name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('plotAreaSqft', 'Plot area', unit: 'sqft'),
      _sel('constructionStatus', 'Construction status', const [FieldOption('READY', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('RESALE', 'Resale'), FieldOption('NEW_BUILT', 'Newly built')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('waterSupply', 'Water supply', const [FieldOption('MUNICIPAL', 'Municipal / authority'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')]),
      _sel('propertyAge', 'Age of property', const [FieldOption('NEW', 'New / under 1 year'), FieldOption('1_5', '1 – 5 years'), FieldOption('5_10', '5 – 10 years'), FieldOption('10_PLUS', '10+ years')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('basement', 'Basement'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
      _bool('gatedCommunity', 'Gated entry'),
      _bool('privateGarden', 'Private garden / lawn'),
      _bool('servantQuarter', 'Servant quarter'),
    ],
  ),
  'FARM_HOUSE': TypeSpec(
    type: 'FARM_HOUSE',
    label: 'Farm house',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Super built-up area (sqft)'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('lawnAreaSqft', 'Open green lawn area', unit: 'sqft'),
      _sel('constructionStatus', 'Construction status', const [FieldOption('READY', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('RESALE', 'Resale'), FieldOption('NEW_BUILT', 'Newly built')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _num('parkingSpaces', 'Internal parking (cars)'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('waterSupply', 'Water supply', const [FieldOption('MUNICIPAL', 'Municipal / authority'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('security24x7', '24x7 security'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('kidsPlayZone', 'Kids play zone'),
    ],
  ),
  'PENTHOUSE': TypeSpec(
    type: 'PENTHOUSE',
    label: 'Penthouse',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'societyName': 'Society / tower name'},
    required: const ['bedrooms', 'areaSqft'],
    furnishingOptions: _furnishedLuxury,
    extras: [
      _num('terraceAreaSqft', 'Terrace area', unit: 'sqft'),
      _num('balconies', 'Balconies'),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('viewType', 'View', const [FieldOption('PARK', 'Park view'), FieldOption('GOLF', 'Golf course view'), FieldOption('CITY', 'City skyline view'), FieldOption('POOL', 'Pool view'), FieldOption('NONE', 'None')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('propertyAge', 'Age of property', const [FieldOption('NEW', 'New / under 1 year'), FieldOption('1_5', '1 – 5 years'), FieldOption('5_10', '5 – 10 years'), FieldOption('10_PLUS', '10+ years')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('privateTerrace', 'Private open roof terrace'),
      _bool('jacuzzi', 'Jacuzzi'),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
    ],
  ),
  'DUPLEX': TypeSpec(
    type: 'DUPLEX',
    label: 'Duplex',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Starting floor', 'societyName': 'Society / colony name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('balconies', 'Balconies'),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _sel('constructionStatus', 'Construction status', const [FieldOption('READY', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('RESALE', 'Resale'), FieldOption('NEW_BUILT', 'Newly built')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('propertyAge', 'Age of property', const [FieldOption('NEW', 'New / under 1 year'), FieldOption('1_5', '1 – 5 years'), FieldOption('5_10', '5 – 10 years'), FieldOption('10_PLUS', '10+ years')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('studyRoom', 'Study room'),
      _bool('servantRoom', 'Servant room'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('gasPipeline', 'Gas pipeline'),
      _bool('basement', 'Basement'),
      _bool('liftAvailable', 'Lift available'),
      _bool('clubhouse', 'Clubhouse'),
      _bool('swimmingPool', 'Swimming pool'),
      _bool('gym', 'Gym'),
      _bool('park', 'Park / green belt'),
      _bool('security24x7', '24x7 security'),
    ],
  ),
  'PG': TypeSpec(
    type: 'PG',
    label: 'PG / co-living',
    fields: const ['pgGender', 'pgSharing', 'foodIncluded', 'furnishing', 'floorNumber', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'floorNumber': 'Floor', 'societyName': 'PG / society name', 'maintenanceCharges': 'Maintenance / utility charges (₹ / month)'},
    required: const ['pgGender', 'pgSharing'],
    extras: [
      _sel('preferredTenants', 'Preferred tenants', const [FieldOption('STUDENTS', 'Students'), FieldOption('PROFESSIONALS', 'Working professionals'), FieldOption('BOTH', 'Both')]),
      _sel('mealPlan', 'Meal plan', const [FieldOption('NONE', 'Without food'), FieldOption('BREAKFAST_DINNER', 'Breakfast + dinner'), FieldOption('THREE', 'Breakfast + lunch + dinner')]),
      _sel('roomType', 'Rooms', const [FieldOption('AC', 'AC'), FieldOption('NON_AC', 'Non-AC'), FieldOption('BOTH', 'Both available')]),
      _sel('parkingType', 'Car parking', const [FieldOption('COVERED', 'Covered'), FieldOption('BASEMENT', 'Basement'), FieldOption('OPEN', 'Open')]),
      _num('totalBeds', 'Total beds in the PG'),
      _num('noticePeriodDays', 'Notice period', unit: 'days'),
      const ExtraField('gateClosingTime', 'Gate closing time', ExtraKind.text, placeholder: 'e.g. 11:00 PM'),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('attachedWashroom', 'Attached washroom'),
      _bool('bed', 'Bed with mattress'),
      _bool('wardrobe', 'Personal wardrobe'),
      _bool('studyTable', 'Study table & chair'),
      _bool('wifi', 'Wi-Fi / high-speed internet'),
      _bool('geyser', 'Geyser'),
      _bool('roWater', 'RO drinking water'),
      _bool('washingMachine', 'Washing machine'),
      _bool('laundry', 'Laundry service'),
      _bool('housekeeping', 'Daily housekeeping'),
      _bool('visitorsAllowed', 'Visitors allowed'),
    ],
  ),
  'PLOT': TypeSpec(
    type: 'PLOT',
    label: 'Plot',
    fields: const ['areaSqft', 'facingDirection', 'societyName', 'securityDeposit'],
    labels: const {'areaSqft': 'Total plot area (sqft)', 'societyName': 'Layout / project name'},
    required: const ['areaSqft'],
    extras: [
      _sel('plotType', 'Land type', const [FieldOption('RESIDENTIAL', 'Residential'), FieldOption('COMMERCIAL', 'Commercial'), FieldOption('INDUSTRIAL', 'Industrial'), FieldOption('INSTITUTIONAL', 'Institutional'), FieldOption('AGRICULTURAL', 'Agricultural')]),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('plotLengthFt', 'Length', unit: 'ft'),
      _num('plotWidthFt', 'Width', unit: 'ft'),
      _num('roadWidthFt', 'Width of the road in front', unit: 'ft'),
      _sel('ownershipType', 'Title & approval', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LEASEHOLD', 'Leasehold (authority allotted)'), FieldOption('SOCIETY', 'Society allotted')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('boundaryWall', 'Boundary wall / fencing'),
      _bool('leaseStatus', 'Already on lease'),
      _bool('cornerPlot', 'Corner plot'),
      _bool('gatedLayout', 'In a gated layout'),
    ],
  ),
  'LAND': TypeSpec(
    type: 'LAND',
    label: 'Land',
    fields: const ['facingDirection', 'securityDeposit'],
    required: const [],
    extras: [
      _sel('plotType', 'Land type', const [FieldOption('RESIDENTIAL', 'Residential'), FieldOption('COMMERCIAL', 'Commercial'), FieldOption('INDUSTRIAL', 'Industrial'), FieldOption('INSTITUTIONAL', 'Institutional'), FieldOption('AGRICULTURAL', 'Agricultural')]),
      _num('landArea', 'Land area'),
      _sel('landUnit', 'Area unit', const [FieldOption('BIGHA', 'Bigha'), FieldOption('ACRE', 'Acre')]),
      _sel('ownershipType', 'Title & approval', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LEASEHOLD', 'Leasehold (authority allotted)'), FieldOption('SOCIETY', 'Society allotted')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _bool('tubewell', 'Tubewell / water source'),
      _bool('electricity', 'Electricity connection'),
      _bool('boundaryWall', 'Boundary wall / fencing'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('leaseStatus', 'Already on lease'),
    ],
  ),
  'COMMERCIAL_PLOT': TypeSpec(
    type: 'COMMERCIAL_PLOT',
    label: 'Commercial plot',
    fields: const ['areaSqft', 'facingDirection', 'securityDeposit'],
    labels: const {'areaSqft': 'Total plot area (sqft)'},
    required: const ['areaSqft'],
    extras: [
      _sel('plotFormat', 'Plot format', const [FieldOption('AUTHORITY', 'Authority sector commercial plot'), FieldOption('HIGH_STREET', 'High-street market plot'), FieldOption('MALL', 'Mall / complex plot'), FieldOption('MIXED', 'Mixed-use commercial land')]),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _sel('ownershipType', 'Title & approval', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LEASEHOLD', 'Leasehold (authority allotted)'), FieldOption('SOCIETY', 'Society allotted')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _bool('boundaryWall', 'Boundary wall / fencing'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('leaseStatus', 'Already on lease'),
      _bool('waterConnection', 'Water connection'),
    ],
  ),
  'OFFICE': TypeSpec(
    type: 'OFFICE',
    label: 'Office space',
    fields: const ['areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'societyName': 'Business park / tower name'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _num('seats', 'Work stations'),
      _num('cabins', 'Cabins'),
      _num('directorCabins', 'Director cabins'),
      _num('managerCabins', 'Manager cabins'),
      _num('conferenceRooms', 'Conference rooms'),
      _num('meetingRooms', 'Meeting rooms'),
      _num('washrooms', 'Washrooms'),
      _sel('washroomType', 'Washroom type', const [FieldOption('PRIVATE', 'Private'), FieldOption('COMMON', 'Common')]),
      _sel('pantryType', 'Pantry', const [FieldOption('COVERED', 'Covered'), FieldOption('UNCOVERED', 'Uncovered')]),
      _num('parkingSpaces', 'Car parking slots'),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('reception', 'Reception'),
      _bool('waitingArea', 'Waiting area'),
      _bool('ac', 'AC installed'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('bankLoan', 'Bank loan available'),
      _bool('cafeteria', 'Cafeteria'),
    ],
  ),
  'SHOP': TypeSpec(
    type: 'SHOP',
    label: 'Shop / showroom',
    fields: const ['areaSqft', 'carpetAreaSqft', 'floorNumber', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Floor (ground = 0)', 'societyName': 'Market / mall / complex name'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _sel('shopType', 'Shop type', const [FieldOption('MARKET', 'Market shop'), FieldOption('COMPLEX', 'Society / commercial complex shop'), FieldOption('MALL', 'Mall retail shop')]),
      _sel('floorLevel', 'Floor level', const [FieldOption('LOWER_GROUND', 'Lower ground (basement)'), FieldOption('GROUND', 'Ground floor'), FieldOption('FIRST', '1st floor'), FieldOption('UPPER', 'Food court / upper floor')]),
      _sel('position', 'Position', const [FieldOption('MAIN_ROAD', 'Main-road facing'), FieldOption('CORNER', 'Corner (2 sides open)'), FieldOption('INNER', 'Inner corridor'), FieldOption('PLAZA', 'Plaza / courtyard facing'), FieldOption('MALL_UNIT', 'Indoor mall unit')]),
      _sel('entranceType', 'Entrance', const [FieldOption('SHUTTER', 'Rolling shutter'), FieldOption('GLASS', 'Toughened glass front'), FieldOption('BOOTH', 'Booth')]),
      _sel('washroomType', 'Washroom type', const [FieldOption('PRIVATE', 'Private'), FieldOption('COMMON', 'Common')]),
      _sel('shopUse', 'Shop used for', const [FieldOption('RETAIL', 'Retail / showroom'), FieldOption('GROCERY', 'Grocery / pharmacy'), FieldOption('SALON', 'Salon / clinic'), FieldOption('BANK', 'Bank / ATM')]),
      const ExtraField('suitableFor', 'Suitable for', ExtraKind.text, placeholder: 'e.g. showroom, clinic'),
      _num('frontageFt', 'Frontage (width on the road)', unit: 'ft'),
      _num('parkingSpaces', 'Car parking slots'),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('waterConnection', 'Water connection'),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('fireNoc', 'Fire NOC'),
      _bool('washroom', 'Washroom inside'),
      _bool('mainRoadFacing', 'Main-road facing'),
      _bool('mezzanine', 'Mezzanine / extra floor'),
    ],
  ),
  'CAFE_RESTAURANT': TypeSpec(
    type: 'CAFE_RESTAURANT',
    label: 'Cafe / restaurant',
    fields: const ['areaSqft', 'carpetAreaSqft', 'floorNumber', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Floor (ground = 0)', 'societyName': 'Market / mall / building name'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [
      _sel('spaceFormat', 'Space format', const [FieldOption('FINE_DINE', 'Fine dine'), FieldOption('CASUAL', 'Casual dine restaurant'), FieldOption('LOUNGE_BAR', 'Lounge / bar'), FieldOption('ROOFTOP', 'Rooftop / terrace dining')]),
      _sel('locationType', 'Location type', const [FieldOption('HIGH_STREET', 'High-street market'), FieldOption('PLAZA', 'Society commercial plaza / ground floor'), FieldOption('MALL', 'Mall / food court'), FieldOption('INDEPENDENT', 'Independent building'), FieldOption('HIGHWAY', 'Highway / expressway belt')]),
      _sel('position', 'Position', const [FieldOption('MAIN_ROAD', 'Main-road facing'), FieldOption('CORNER', 'Corner (2 sides open)'), FieldOption('INNER', 'Inner corridor'), FieldOption('PLAZA', 'Plaza / courtyard facing'), FieldOption('MALL_UNIT', 'Indoor mall unit')]),
      _sel('floorLevel', 'Floor level', const [FieldOption('LOWER_GROUND', 'Lower ground (basement)'), FieldOption('GROUND', 'Ground floor'), FieldOption('FIRST', '1st floor'), FieldOption('UPPER', 'Food court / upper floor')]),
      _num('seatingAreaSqft', 'Seating area', unit: 'sqft'),
      _num('kitchenAreaSqft', 'Kitchen area', unit: 'sqft'),
      _num('chairs', 'Number of chairs'),
      _num('tables', 'Number of tables'),
      _sel('entranceType', 'Entrance', const [FieldOption('SHUTTER', 'Rolling shutter'), FieldOption('GLASS', 'Toughened glass front'), FieldOption('BOOTH', 'Booth')]),
      _sel('washroomType', 'Washroom type', const [FieldOption('PRIVATE', 'Private'), FieldOption('COMMON', 'Common')]),
      const ExtraField('customerParking', 'Customer parking / valet', ExtraKind.text, placeholder: 'e.g. cars and two-wheelers'),
      _sel('constructionStatus', 'Construction status', const [FieldOption('READY', 'Ready to move'), FieldOption('UNDER_CONSTRUCTION', 'Under construction'), FieldOption('RESALE', 'Resale'), FieldOption('NEW_BUILT', 'Newly built')]),
      _sel('titleStatus', 'Title / loan status', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LOAN_AVAILABLE', 'Bank loan available'), FieldOption('LOAN_PENDING', 'Loan pending')]),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('outdoorSeating', 'Outdoor / open seating'),
      _bool('furniture', 'Furniture'),
      _bool('counter', 'Counter'),
      _bool('lighting', 'Lighting'),
      _bool('ac', 'AC installed'),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('waterConnection', 'Water connection'),
      _bool('cctv', 'CCTV'),
      _bool('fireNoc', 'Fire NOC'),
      _bool('security24x7', '24x7 security'),
    ],
  ),
  'WAREHOUSE': TypeSpec(
    type: 'WAREHOUSE',
    label: 'Warehouse / godown',
    fields: const ['areaSqft', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Covered shed / built-up area (sqft)', 'societyName': 'Industrial park / estate name'},
    required: const ['areaSqft'],
    extras: [
      _sel('warehouseFormat', 'Warehouse format', const [FieldOption('PEB', 'Pre-engineered building shed'), FieldOption('RCC', 'RCC industrial godown'), FieldOption('COLD', 'Cold storage'), FieldOption('LOGISTICS', 'Logistics park'), FieldOption('SHED', 'Covered shed')]),
      _num('areaGaj', 'Area in gaj (if not in sqft)', unit: 'gaj'),
      _num('landAreaSqft', 'Total land area', unit: 'sqft'),
      _num('clearHeightFt', 'Clear height', unit: 'ft'),
      _num('loadingDocks', 'Loading docks'),
      _num('powerLoadKw', 'Power load', unit: 'kW'),
      _sel('flooring', 'Flooring / structure', const [FieldOption('RCC', 'RCC'), FieldOption('PEB', 'PEB shed'), FieldOption('INDUSTRIAL', 'Industrial flooring')]),
      _sel('truckAccess', 'Vehicle access', const [FieldOption('SMALL', 'Small vehicles'), FieldOption('TRUCK', 'Trucks'), FieldOption('CONTAINER', '40 ft container')]),
      _sel('floorLevel', 'Floor level', const [FieldOption('LOWER_GROUND', 'Lower ground (basement)'), FieldOption('GROUND', 'Ground floor'), FieldOption('FIRST', '1st floor'), FieldOption('UPPER', 'Food court / upper floor')]),
      _sel('position', 'Position', const [FieldOption('MAIN_ROAD', 'Main-road facing'), FieldOption('CORNER', 'Corner (2 sides open)'), FieldOption('INNER', 'Inner corridor'), FieldOption('PLAZA', 'Plaza / courtyard facing'), FieldOption('MALL_UNIT', 'Indoor mall unit')]),
      const ExtraField('nearBy', 'Near by (landmark)', ExtraKind.text, placeholder: 'e.g. near the bus stand'),
      _sel('powerBackup', 'Power backup', const [FieldOption('NONE', 'None'), FieldOption('PARTIAL', 'Partial (lights & fans)'), FieldOption('FULL', 'Full')]),
      _bool('rollingShutter', 'Rolling shutters'),
      _bool('openParking', 'Open parking'),
      _bool('fireNoc', 'Fire NOC'),
      _bool('washroom', 'Washroom'),
      _bool('waterConnection', 'Water connection'),
      _bool('commercialElectricity', 'Commercial electricity'),
      _bool('security24x7', '24x7 security'),
      _bool('cctv', 'CCTV'),
      _bool('officeSpace', 'Office space inside'),
      _bool('fireSafety', 'Fire-safety system'),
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
