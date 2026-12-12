/// The property kinds a customer can ask for (value = backend PropertyType).
const kPropertyTypeOptions = <(String, String)>[
  ('Flat', 'APARTMENT'),
  ('Builder Apartment', 'BUILDER_FLOOR'),
  ('House', 'INDEPENDENT_HOUSE'),
  ('Villa', 'VILLA'),
  ('Farm House', 'FARM_HOUSE'),
  ('Penthouse', 'PENTHOUSE'),
  ('Duplex', 'DUPLEX'),
  ('PG', 'PG'),
  ('Plot', 'PLOT'),
  ('Land', 'LAND'),
  ('Commercial Plot', 'COMMERCIAL_PLOT'),
  ('Office', 'OFFICE'),
  ('Shop', 'SHOP'),
  ('Cafe / Restaurant', 'CAFE_RESTAURANT'),
  ('Warehouse', 'WAREHOUSE'),
];

/// Kinds where a BHK size makes sense.
bool propertyTypeHasBhk(String? type) =>
    type == null || const {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'FARM_HOUSE', 'PENTHOUSE', 'DUPLEX'}.contains(type);

/// Kinds sold in projects / societies: Rent and Buy search say "Search project, city, locality" for these (and for
/// "any type"); for plots, land and commercial it is just "Search city, locality".
bool propertyTypeHasProject(String? type) =>
    type == null || const {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'FARM_HOUSE', 'PENTHOUSE', 'DUPLEX', 'PG'}.contains(type);

/// Kinds whose size the Sell / Rent Out forms ask as "Area in Sq ft = Area in Gaj" (plots, land and warehouses get
/// the multi-unit converter instead).
bool propertyTypeHasSqftGaj(String? type) =>
    const {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'FARM_HOUSE', 'PENTHOUSE', 'DUPLEX', 'CAFE_RESTAURANT', 'OFFICE', 'SHOP'}.contains(type);

/// Kinds that carry a Property Status (Ready to move / Under construction / New launch) in Buy and Sell.
bool propertyTypeHasStatus(String? type) => propertyTypeHasSqftGaj(type);

/// Property Status values, the same codes the website saves (typeDetails.propertyStatus).
const kPropertyStatusOptions = <(String, String)>[
  ('Ready to move', 'READY_TO_MOVE'),
  ('Under construction', 'UNDER_CONSTRUCTION'),
  ('New launch', 'NEW_LAUNCH'),
];

String? propertyStatusLabel(String? code) {
  for (final o in kPropertyStatusOptions) {
    if (o.$2 == code) return o.$1;
  }
  return null;
}

/// Kinds where the owner gives the size in square feet instead of BHK.
bool propertyTypeHasArea(String? type) => const {'PLOT', 'COMMERCIAL_PLOT', 'OFFICE', 'SHOP', 'CAFE_RESTAURANT', 'WAREHOUSE', 'FARM_HOUSE'}.contains(type);

/// Kinds whose size is also shown in gaj.
bool propertyTypeShowsGaj(String? type) => const {'WAREHOUSE', 'SHOP', 'PLOT', 'FARM_HOUSE', 'INDEPENDENT_HOUSE', 'VILLA', 'COMMERCIAL_PLOT'}.contains(type);

/// 1 gaj = 9 sq ft. Gaj for a size typed in square feet; empty when nothing is typed.
String gajOfSqft(String sqft) {
  final feet = int.tryParse(sqft) ?? 0;
  if (feet <= 0) return '';
  return (feet / 9).toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');
}

/// Square feet (whole number) for a size typed in gaj; empty when nothing is typed.
String sqftOfGaj(String gaj) {
  final value = double.tryParse(gaj) ?? 0;
  if (value <= 0) return '';
  return (value * 9).round().toString();
}

/// Land is measured in bigha or acre. 1 acre = 1.6 bigha (the usual pucca bigha of UP / Haryana, 0.625 acre).
const bighaPerAcre = 1.6;

String _trim(double v) => v.toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');

/// Acre for a size typed in bigha; empty when nothing is typed.
String acreOfBigha(String bigha) {
  final v = double.tryParse(bigha) ?? 0;
  return v > 0 ? _trim(v / bighaPerAcre) : '';
}

/// Bigha for a size typed in acre; empty when nothing is typed.
String bighaOfAcre(String acre) {
  final v = double.tryParse(acre) ?? 0;
  return v > 0 ? _trim(v * bighaPerAcre) : '';
}
