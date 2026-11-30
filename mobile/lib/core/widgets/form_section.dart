import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// Groups related form fields into a white card with a section title
/// (and an optional numbered step badge for multi-step flows).
class FormSection extends StatelessWidget {
  const FormSection({
    super.key,
    required this.title,
    required this.children,
    this.subtitle,
    this.stepNumber,
  });

  final String title;
  final String? subtitle;
  final int? stepNumber;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final gapped = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) gapped.add(const SizedBox(height: AppSpacing.md));
      gapped.add(children[i]);
    }

    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.border),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (stepNumber != null) ...[
                Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(gradient: AppColors.gradientPrimary, shape: BoxShape.circle),
                  child: Text('$stepNumber', style: AppTextStyles.small.copyWith(color: AppColors.textOnPrimary, fontWeight: FontWeight.w700)),
                ),
                const SizedBox(width: AppSpacing.sm),
              ],
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(top: stepNumber != null ? 2 : 0),
                  child: Text(title, style: AppTextStyles.h3),
                ),
              ),
            ],
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 3),
            Padding(
              padding: EdgeInsets.only(left: stepNumber != null ? 34 : 0),
              child: Text(subtitle!, style: Theme.of(context).textTheme.bodySmall),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          ...gapped,
        ],
      ),
    );
  }
}
