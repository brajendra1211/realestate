import 'area_units.dart';

/// Rupee helpers for the calculators, mirroring src/lib/amountInWords.ts on the website.

const _ones = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const _tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

String _belowHundred(int n) => n < 20 ? _ones[n] : _tens[n ~/ 10] + (n % 10 != 0 ? '-${_ones[n % 10]}' : '');

String _belowThousand(int n) {
  final h = n ~/ 100, rest = n % 100;
  return [if (h > 0) '${_ones[h]} Hundred', if (rest > 0) _belowHundred(rest)].join(' ');
}

String _indianWords(int n) {
  if (n == 0) return 'Zero';
  final crore = n ~/ 10000000, lakh = (n % 10000000) ~/ 100000, thousand = (n % 100000) ~/ 1000, rest = n % 1000;
  return [
    if (crore > 0) '${_indianWords(crore)} Crore',
    if (lakh > 0) '${_belowHundred(lakh)} Lakh',
    if (thousand > 0) '${_belowHundred(thousand)} Thousand',
    if (rest > 0) _belowThousand(rest),
  ].join(' ');
}

/// 5000000 → "Fifty Lakh Rupees"; empty for 0 or less.
String amountInWords(num amount) {
  if (!amount.isFinite) return '';
  final n = amount.round();
  if (n <= 0) return '';
  return '${_indianWords(n)} ${n == 1 ? 'Rupee' : 'Rupees'}';
}

/// ₹1,04,13,879
String inr(num amount) => '₹${formatArea(amount.isFinite ? amount.roundToDouble() : 0)}';

/// ₹1.35 Cr, ₹45.5 L, ₹12.4 K, ₹850: for tight spaces such as the middle of a ring chart.
String shortInr(num amount) {
  final n = amount.isFinite ? amount.round() : 0;
  String f(double x) => areaPlain((x * 100).roundToDouble() / 100);
  if (n >= 10000000) return '₹${f(n / 10000000)} Cr';
  if (n >= 100000) return '₹${f(n / 100000)} L';
  if (n >= 1000) return '₹${f(n / 1000)} K';
  return '₹$n';
}
