import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../utils/amount_words.dart';

/// "₹833 per sq ft · ₹7,500 per gaj"; empty until both the price and the area are known.
String areaRateText(num price, num sqft, {bool perMonth = false}) {
  if (price <= 0 || sqft <= 0) return '';
  String rate(double x) => inr(x < 100 ? (x * 100).round() / 100 : x.round());
  final month = perMonth ? ' / month' : '';
  return '${rate(price / sqft)} per sq ft · ${rate(price * 9 / sqft)} per gaj$month';
}

/// The price worked out per unit of area, shown next to the area box. Follows the price as it is typed.
class AreaRate extends StatelessWidget {
  const AreaRate({super.key, required this.price, required this.sqft, this.area, this.perMonth = false});

  final TextEditingController price;

  /// The area in square feet right now; [area] also rebuilds the line when that box changes.
  final num Function() sqft;
  final TextEditingController? area;
  final bool perMonth;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([price, area]),
      builder: (context, _) {
        final text = areaRateText(num.tryParse(price.text.trim().replaceAll(',', '')) ?? 0, sqft(), perMonth: perMonth);
        if (text.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Text(text, style: AppTextStyles.bodyBold.copyWith(color: AppColors.primary)),
        );
      },
    );
  }
}
