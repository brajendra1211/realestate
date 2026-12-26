/// Human-readable labels for the backend's Prisma enum values.
class EnumLabels {
  EnumLabels._();

  static String listingType(String value) => switch (value) {
        'SALE' => 'For Sale',
        'RENT' => 'For Rent',
        _ => value,
      };

  static String propertyType(String value) => switch (value) {
        'APARTMENT' => 'Flat',
        'VILLA' => 'Villa',
        'INDEPENDENT_HOUSE' => 'Independent House',
        'PLOT' => 'Plot',
        'BUILDER_FLOOR' => 'Builder Apartment',
        'FARM_HOUSE' => 'Farm House',
        'LAND' => 'Land / Commercial Land',
        'COMMERCIAL_PLOT' => 'Commercial Plot',
        'BUSINESS_SETUP' => 'Commercial Properties',
        'CAFE_RESTAURANT' => 'Cafe / Restaurant',
        'PENTHOUSE' => 'Penthouse',
        'DUPLEX' => 'Duplex',
        'SHOP' => 'Shop',
        'WAREHOUSE' => 'Warehouse',
        'PG' => 'PG',
        'COMMERCIAL' => 'Commercial',
        'OFFICE' => 'Office',
        _ => value,
      };

  static String badge(String value) => switch (value) {
        'TOP_SELLER' => 'Top Seller',
        'FASTEST_RESPONDER' => 'Fastest Responder',
        '5-STAR' => '5-Star Channel Partner',
        _ => value,
      };
}
