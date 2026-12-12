import 'property_type_options.dart';
import 'property_type_spec.dart';

/// The multi-unit area converter's units and factors, mirroring AREA_UNIT_SQFT in src/lib/propertyTypeSpec.ts:
/// keep the factors identical. The unit labels (with the states that use them) come from the generated spec.

/// Plots, commercial plots, land and warehouses are entered in any Indian unit.
bool propertyTypeUsesAreaConverter(String? type) => const {'PLOT', 'COMMERCIAL_PLOT', 'LAND', 'WAREHOUSE'}.contains(type);

List<FieldOption> get areaUnitOptions => specFor('PLOT', null).extras.firstWhere((e) => e.key == 'areaUnit').options;

const areaUnitSqft = <String, double>{
  'SQFT': 1,
  'GAJ': 9,
  'SQM': 10.7639,
  'ACRE': 43560,
  'HECTARE': 107639.1,
  'GUNTHA': 1089,
  'CENT': 435.6,
  'GROUND': 2400,
  'BIGHA_UP': 43560 / bighaPerAcre, // 27,225 sq ft: the same pucca bigha as the Bigha = Acre boxes
  'BIGHA_WB': 14400,
  'KANAL': 5445,
  'MARLA': 272.25,
  'KATTHA': 43560 / bighaPerAcre / 20, // 1/20 of a pucca bigha
};

const areaUnitShort = <String, String>{
  'SQFT': 'sq ft', 'GAJ': 'gaj', 'SQM': 'sq m', 'ACRE': 'acre', 'HECTARE': 'hectare', 'GUNTHA': 'guntha', 'CENT': 'cent',
  'GROUND': 'ground', 'BIGHA_UP': 'bigha (UP/MP)', 'BIGHA_WB': 'bigha (WB/Bihar)', 'KANAL': 'kanal', 'MARLA': 'marla', 'KATTHA': 'kattha',
};

/// Square feet in [value] of [unit], or null when either is missing.
double? sqftOfArea(String value, String unit) {
  final n = double.tryParse(value.trim());
  final f = areaUnitSqft[unit];
  return n != null && n > 0 && f != null ? n * f : null;
}

/// [sqft] expressed in [unit], rounded for display.
double areaInUnit(double sqft, String unit) {
  final v = sqft / (areaUnitSqft[unit] ?? 1);
  return v >= 100 ? (v * 100).roundToDouble() / 100 : (v * 10000).roundToDouble() / 10000;
}

/// A plain number for a form field: no trailing ".0".
String areaPlain(double n) => n == n.roundToDouble() ? n.toInt().toString() : n.toString();

/// Indian digit grouping: 1,36,125.5
String formatArea(double n) {
  final plain = areaPlain(n);
  final dot = plain.indexOf('.');
  final whole = dot < 0 ? plain : plain.substring(0, dot);
  final frac = dot < 0 ? '' : plain.substring(dot);
  if (whole.length <= 3) return whole + frac;
  final last3 = whole.substring(whole.length - 3);
  var rest = whole.substring(0, whole.length - 3);
  final groups = <String>[];
  while (rest.length > 2) {
    groups.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) groups.insert(0, rest);
  return '${groups.join(',')},$last3$frac';
}
