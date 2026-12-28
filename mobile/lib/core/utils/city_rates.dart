import '../../models/public_listing.dart';

const _homes = {'APARTMENT', 'BUILDER_FLOOR', 'INDEPENDENT_HOUSE', 'VILLA', 'PENTHOUSE', 'DUPLEX'};

/// Average asking price per sq ft of the homes for sale in each city, from the listings themselves.
/// A city needs at least two homes with a size; one home is not an average.
List<({String city, int rate, int homes})> cityRates(List<PublicListingSummary> listings) {
  final rates = <String, List<double>>{};
  for (final l in listings) {
    final area = l.areaSqft ?? 0;
    if (l.listingType != 'SALE' || area <= 0 || l.price <= 0 || l.city.isEmpty || !_homes.contains(l.propertyType)) continue;
    (rates[l.city] ??= []).add(l.price / area);
  }
  return [
    for (final e in rates.entries)
      if (e.value.length >= 2) (city: e.key, rate: (e.value.reduce((a, b) => a + b) / e.value.length).round(), homes: e.value.length),
  ]..sort((a, b) => b.homes.compareTo(a.homes));
}
