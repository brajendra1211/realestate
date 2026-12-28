import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// Label on the left, answer on the right, one pair per line.
class DetailRows extends StatelessWidget {
  const DetailRows(this.rows, {super.key});

  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          for (final (label, value) in rows)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(flex: 2, child: Text(label, style: AppTextStyles.caption)),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(flex: 3, child: Text(value, style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w600, color: AppColors.textPrimary))),
                ],
              ),
            ),
        ],
      );
}
