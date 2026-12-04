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
const _furnishedCommercial = [
  FieldOption('FURNISHED', 'Fully fitted & furnished'),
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

final _propertyAge = _sel('propertyAge', 'Age of property', const [
  FieldOption('NEW', 'New / under 1 year'),
  FieldOption('1_5', '1 – 5 years'),
  FieldOption('5_10', '5 – 10 years'),
  FieldOption('10_PLUS', '10+ years'),
]);
final _powerBackup = _sel('powerBackup', 'Power backup', const [
  FieldOption('NONE', 'None'),
  FieldOption('PARTIAL', 'Partial (lights & fans)'),
  FieldOption('FULL', 'Full'),
]);
final _parking = _num('parkingSpaces', 'Parking spaces', hint: 'e.g. 1');

const _homeFields = [
  'bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing',
  'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly',
];

final Map<String, TypeSpec> typeSpecs = {
  'APARTMENT': TypeSpec(
    type: 'APARTMENT',
    label: 'Flat / apartment',
    fields: _homeFields,
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'societyName': 'Society / tower name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [_num('balconies', 'Balconies', hint: 'e.g. 2'), _parking, _propertyAge, _bool('liftAvailable', 'Lift available'), _powerBackup],
    otherRooms: true,
  ),
  'PENTHOUSE': TypeSpec(
    type: 'PENTHOUSE',
    label: 'Penthouse',
    fields: _homeFields,
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'societyName': 'Society / tower name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [_bool('privateTerrace', 'Private terrace'), _num('terraceAreaSqft', 'Terrace area', unit: 'sqft'), _num('balconies', 'Balconies'), _parking, _propertyAge, _bool('liftAvailable', 'Lift available')],
    otherRooms: true,
  ),
  'DUPLEX': TypeSpec(
    type: 'DUPLEX',
    label: 'Duplex',
    fields: _homeFields,
    labels: const {'areaSqft': 'Super built-up area (sqft)', 'floorNumber': 'Starting floor', 'societyName': 'Society / tower name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [_num('balconies', 'Balconies'), _parking, _propertyAge, _bool('liftAvailable', 'Lift available')],
    otherRooms: true,
  ),
  'VILLA': TypeSpec(
    type: 'VILLA',
    label: 'Villa',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'totalFloors', 'furnishing', 'facingDirection', 'societyName', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Built-up area (sqft)', 'totalFloors': 'Floors in the villa', 'societyName': 'Community / project name'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [_num('plotAreaSqft', 'Plot area', unit: 'sqft'), _bool('privateGarden', 'Private garden / lawn'), _bool('swimmingPool', 'Private swimming pool'), _parking, _bool('servantQuarter', 'Servant quarter'), _bool('gatedCommunity', 'In a gated community'), _propertyAge, _powerBackup],
    otherRooms: true,
  ),
  'INDEPENDENT_HOUSE': TypeSpec(
    type: 'INDEPENDENT_HOUSE',
    label: 'Independent house / builder floor',
    fields: const ['bedrooms', 'bathrooms', 'areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'facingDirection', 'maintenanceCharges', 'securityDeposit', 'bachelorFriendly'],
    labels: const {'areaSqft': 'Built-up area (sqft)', 'floorNumber': 'Floor you are renting (ground = 0)', 'totalFloors': 'Floors in the building'},
    required: const ['bedrooms', 'areaSqft'],
    extras: [
      _num('plotAreaSqft', 'Plot area', unit: 'sqft'),
      _parking,
      _propertyAge,
      _bool('separateEntrance', 'Separate entrance'),
      _sel('waterSupply', 'Water supply', const [FieldOption('MUNICIPAL', 'Municipal'), FieldOption('BOREWELL', 'Borewell'), FieldOption('BOTH', 'Both')]),
    ],
    otherRooms: true,
  ),
  'PG': TypeSpec(
    type: 'PG',
    label: 'PG / co-living',
    fields: const ['pgGender', 'pgSharing', 'foodIncluded', 'furnishing', 'floorNumber', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'floorNumber': 'Floor', 'societyName': 'PG / hostel name', 'maintenanceCharges': 'Maintenance / utility charges (₹ / month)'},
    required: const ['pgGender', 'pgSharing'],
    extras: [
      _num('totalBeds', 'Total beds in the PG', hint: 'e.g. 24'),
      _sel('roomType', 'Rooms', const [FieldOption('AC', 'AC'), FieldOption('NON_AC', 'Non-AC'), FieldOption('BOTH', 'Both available')]),
      _bool('attachedWashroom', 'Attached washroom'),
      _num('noticePeriodDays', 'Notice period', unit: 'days'),
      const ExtraField('gateClosingTime', 'Gate closing time', ExtraKind.text, placeholder: 'e.g. 11:00 PM'),
      _bool('visitorsAllowed', 'Visitors allowed'),
      _bool('laundry', 'Laundry service'),
      _bool('housekeeping', 'Daily housekeeping'),
    ],
  ),
  'PLOT': TypeSpec(
    type: 'PLOT',
    label: 'Plot / land',
    fields: const ['areaSqft', 'facingDirection', 'societyName', 'securityDeposit'],
    labels: const {'areaSqft': 'Plot area (sqft)', 'societyName': 'Layout / project name'},
    required: const ['areaSqft'],
    extras: [
      _sel('plotType', 'Plot type', const [FieldOption('RESIDENTIAL', 'Residential'), FieldOption('COMMERCIAL', 'Commercial'), FieldOption('AGRICULTURAL', 'Agricultural'), FieldOption('INDUSTRIAL', 'Industrial')]),
      _num('plotLengthFt', 'Length', unit: 'ft'),
      _num('plotWidthFt', 'Width', unit: 'ft'),
      _num('roadWidthFt', 'Width of the road in front', unit: 'ft'),
      _bool('cornerPlot', 'Corner plot'),
      _bool('boundaryWall', 'Boundary wall / fencing'),
      _bool('gatedLayout', 'In a gated layout'),
      _sel('ownershipType', 'Ownership', const [FieldOption('FREEHOLD', 'Freehold'), FieldOption('LEASEHOLD', 'Leasehold'), FieldOption('SOCIETY', 'Society allotted')]),
    ],
  ),
  'OFFICE': TypeSpec(
    type: 'OFFICE',
    label: 'Office space',
    fields: const ['areaSqft', 'carpetAreaSqft', 'floorNumber', 'totalFloors', 'furnishing', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Built-up area (sqft)', 'societyName': 'Business park / tower name'},
    required: const ['areaSqft'],
    furnishingOptions: _furnishedCommercial,
    extras: [_num('seats', 'Workstations / seats'), _num('cabins', 'Cabins'), _num('meetingRooms', 'Meeting rooms'), _num('washrooms', 'Washrooms'), _parking, _powerBackup, _bool('cafeteria', 'Pantry / cafeteria')],
  ),
  'SHOP': TypeSpec(
    type: 'SHOP',
    label: 'Shop / showroom',
    fields: const ['areaSqft', 'carpetAreaSqft', 'floorNumber', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Shop area (sqft)', 'floorNumber': 'Floor (ground = 0)', 'societyName': 'Market / mall / complex name'},
    required: const ['areaSqft'],
    extras: [
      _num('frontageFt', 'Frontage (width on the road)', unit: 'ft'),
      _bool('mainRoadFacing', 'Main-road facing'),
      _bool('washroom', 'Washroom inside'),
      _parking,
      const ExtraField('suitableFor', 'Suitable for', ExtraKind.text, placeholder: 'e.g. showroom, clinic, restaurant'),
      _bool('mezzanine', 'Mezzanine / extra floor'),
    ],
  ),
  'WAREHOUSE': TypeSpec(
    type: 'WAREHOUSE',
    label: 'Warehouse / godown',
    fields: const ['areaSqft', 'societyName', 'maintenanceCharges', 'securityDeposit'],
    labels: const {'areaSqft': 'Covered area (sqft)', 'societyName': 'Industrial park / estate name'},
    required: const ['areaSqft'],
    extras: [
      _num('clearHeightFt', 'Clear height', unit: 'ft'),
      _num('loadingDocks', 'Loading docks'),
      _num('powerLoadKw', 'Power load', unit: 'kW'),
      _sel('flooring', 'Flooring / structure', const [FieldOption('RCC', 'RCC'), FieldOption('PEB', 'PEB shed'), FieldOption('INDUSTRIAL', 'Industrial flooring')]),
      _sel('truckAccess', 'Vehicle access', const [FieldOption('SMALL', 'Small vehicles'), FieldOption('TRUCK', 'Trucks'), FieldOption('CONTAINER', '40 ft container')]),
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
