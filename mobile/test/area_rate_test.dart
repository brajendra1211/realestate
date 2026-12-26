import 'package:bayaestate_app/core/widgets/area_rate.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('price per sq ft and per gaj', () {
    expect(areaRateText(9000000, 12000), '₹750 per sq ft · ₹6,750 per gaj');
    expect(areaRateText(25000, 1000, perMonth: true), '₹25 per sq ft · ₹225 per gaj / month');
    expect(areaRateText(0, 1000), '');
    expect(areaRateText(5000, 0), '');
  });
}
