import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// Semantic kind a [StatusBadge] can render as.
/// `featured` is the glowing gradient badge; use it sparingly.
enum BadgeKind { success, warning, danger, sale, rent, neutral, featured }

/// Small pill for approval statuses (PENDING/APPROVED/REJECTED) and listing tags (For Sale / For Rent / Featured).
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.label, required this.kind});

  final String label;
  final BadgeKind kind;

  Color get _background => switch (kind) {
        BadgeKind.success => AppColors.success.withValues(alpha: 0.14),
        BadgeKind.warning => AppColors.warning.withValues(alpha: 0.18),
        BadgeKind.danger => AppColors.error.withValues(alpha: 0.12),
        BadgeKind.sale => AppColors.primaryDark,
        BadgeKind.rent => AppColors.textSecondary,
        BadgeKind.featured => AppColors.primary,
        BadgeKind.neutral => AppColors.primaryLight,
      };

  // Text colours are chosen to stay readable (WCAG AA) on their own tinted background.
  Color get _foreground => switch (kind) {
        BadgeKind.success => AppColors.successDark,
        BadgeKind.warning => AppColors.warningDark,
        BadgeKind.danger => AppColors.errorDark,
        BadgeKind.sale || BadgeKind.rent => AppColors.textOnPrimary,
        BadgeKind.featured => AppColors.textPrimary,
        BadgeKind.neutral => AppColors.primaryDark,
      };

  @override
  Widget build(BuildContext context) {
    final featured = kind == BadgeKind.featured;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: AppSpacing.xs),
      decoration: BoxDecoration(
        color: featured ? null : _background,
        gradient: featured ? AppColors.gradientPrimary : null,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        boxShadow: featured ? AppColors.neonGlow : null,
      ),
      child: Text(
        label,
        style: AppTextStyles.small.copyWith(color: _foreground, fontWeight: FontWeight.w600),
      ),
    );
  }
}
