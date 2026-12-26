import 'package:flutter/material.dart';

import '../theme/app_text_styles.dart';
import '../utils/amount_words.dart';

/// An amount field with what is typed written in words underneath: 10000 → "Ten Thousand Rupees".
class WithAmountWords extends StatelessWidget {
  const WithAmountWords({super.key, required this.controller, required this.child});

  final TextEditingController controller;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        child,
        ValueListenableBuilder<TextEditingValue>(
          valueListenable: controller,
          builder: (context, value, _) {
            final words = amountInWords(num.tryParse(value.text.trim().replaceAll(',', '')) ?? 0);
            if (words.isEmpty) return const SizedBox.shrink();
            return Padding(padding: const EdgeInsets.only(top: 4), child: Text(words, style: AppTextStyles.caption));
          },
        ),
      ],
    );
  }
}
