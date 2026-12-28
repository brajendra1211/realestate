import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/utils/city_rates.dart';
import 'package:bayaestate_app/models/public_listing.dart';

PublicListingSummary _home(String city, int price, {int? area = 1000, String type = 'APARTMENT', String listing = 'SALE'}) => PublicListingSummary(
      id: '$city$price$area$type$listing',
      slug: 's',
      title: 't',
      description: '',
      listingType: listing,
      propertyType: type,
      areaSqft: area,
      price: price,
      images: const [],
      city: city,
      createdAt: DateTime(2026),
    );

void main() {
  test('averages homes for sale per city and leaves out what would mislead', () {
    final rates = cityRates([
      _home('Noida', 6000000),
      _home('Noida', 8000000),
      _home('Noida', 90000000, type: 'LAND'),
      _home('Noida', 25000, listing: 'RENT'),
      _home('Noida', 5000000, area: null),
      _home('Pune', 7000000), // one home is not an average
    ]);
    expect(rates, [(city: 'Noida', rate: 7000, homes: 2)]);
  });
}
