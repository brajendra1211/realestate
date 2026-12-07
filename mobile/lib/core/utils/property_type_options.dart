/// The property kinds a customer can ask for (value = backend PropertyType).
const kPropertyTypeOptions = <(String, String)>[
  ('Apartment / Flat', 'APARTMENT'),
  ('House', 'INDEPENDENT_HOUSE'),
  ('Villa', 'VILLA'),
  ('Penthouse', 'PENTHOUSE'),
  ('Duplex', 'DUPLEX'),
  ('PG', 'PG'),
  ('Plot / Land', 'PLOT'),
  ('Office', 'OFFICE'),
  ('Shop', 'SHOP'),
  ('Warehouse', 'WAREHOUSE'),
];

/// Kinds where a BHK size makes sense.
bool propertyTypeHasBhk(String? type) =>
    type == null || const {'APARTMENT', 'INDEPENDENT_HOUSE', 'VILLA', 'PENTHOUSE', 'DUPLEX'}.contains(type);

/// Kinds where the owner gives the size in square feet instead of BHK.
bool propertyTypeHasArea(String? type) => const {'PLOT', 'OFFICE', 'SHOP', 'WAREHOUSE'}.contains(type);
