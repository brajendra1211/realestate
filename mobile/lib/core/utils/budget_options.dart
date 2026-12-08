/// Budget steps like the big property sites: Buy in Lac / Cr, Rent per month.
const kBuyBudgetSteps = <int>[
  500000, 1000000, 2000000, 3000000, 4000000, 5000000, 6000000, 7500000, 9000000,
  10000000, 15000000, 20000000, 30000000, 50000000, 100000000,
  // 20, 50, 100, 200, 500 and 1000 Cr
  200000000, 500000000, 1000000000, 2000000000, 5000000000, 10000000000,
];
const kRentBudgetSteps = <int>[2000, 5000, 8000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 200000, 300000, 500000, 750000, 1000000];

List<int> budgetSteps({required bool rent}) => rent ? kRentBudgetSteps : kBuyBudgetSteps;

/// 500000 -> "₹5 Lac", 15000000 -> "₹1.5 Cr", 15000 -> "₹15,000".
String formatBudget(int v, {required bool rent}) {
  if (rent) {
    if (v >= 100000) return '₹${_trim(v / 100000)} Lac';
    final s = v.toString();
    return '₹${s.length > 3 ? '${s.substring(0, s.length - 3)},${s.substring(s.length - 3)}' : s}';
  }
  if (v >= 10000000) return '₹${_trim(v / 10000000)} Cr';
  return '₹${_trim(v / 100000)} Lac';
}

String _trim(double d) => d == d.roundToDouble() ? d.toStringAsFixed(0) : d.toStringAsFixed(1);

/// "₹10,000 - ₹25,000", "Above ₹50,000", "Up to ₹1 Cr"; null when no limit is set.
String? budgetLabelFor(int? min, int? max, {required bool rent}) {
  if (min == null && max == null) return null;
  final suffix = rent ? '/mo' : '';
  if (min != null && max != null) return '${formatBudget(min, rent: rent)} - ${formatBudget(max, rent: rent)}$suffix';
  if (min != null) return 'Above ${formatBudget(min, rent: rent)}$suffix';
  return 'Up to ${formatBudget(max!, rent: rent)}$suffix';
}

/// A typed amount the way people say it: 1000000 -> "10 Lakh", 12550000 -> "1 Crore 25 Lakh 50 Thousand".
String amountInWords(int value) {
  if (value <= 0) return '';
  final parts = <String>[];
  var rest = value;
  for (final (size, name) in const [(10000000, 'Crore'), (100000, 'Lakh'), (1000, 'Thousand')]) {
    if (rest >= size) {
      parts.add('${rest ~/ size} $name');
      rest %= size;
    }
  }
  if (rest > 0) parts.add('$rest');
  return parts.join(' ');
}
