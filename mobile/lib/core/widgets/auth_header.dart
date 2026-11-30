import 'package:flutter/material.dart';

import '../config/app_brand.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';

/// Brand mark + heading shown atop the agent auth screens (login,
/// register) — gives onboarding the same navy/brass identity as the
/// splash and home screens instead of a bare form.
class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key, required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 52,
          height: 52,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.primaryLight,
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: Text(
            AppBrand.name.substring(0, 1).toUpperCase(),
            style: AppTextStyles.display.copyWith(fontWeight: FontWeight.w600, color: AppColors.primaryDark),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        Text(
          title,
          style: AppTextStyles.display.copyWith(fontWeight: FontWeight.w600, color: AppColors.textPrimary, letterSpacing: -0.2),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
      ],
    );
  }
}
