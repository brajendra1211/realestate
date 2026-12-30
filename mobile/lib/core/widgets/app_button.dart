import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../theme/app_theme.dart';
import 'pressable.dart';

enum AppButtonVariant { primary, secondary, text }

/// The app's CTA button. Primary = the logo's blue gradient with a soft glow, secondary = light blue, text = ghost.
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.icon,
    this.loading = false,
    this.expand = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final IconData? icon;
  final bool loading;
  final bool expand;

  bool get _enabled => onPressed != null && !loading;

  @override
  Widget build(BuildContext context) {
    final active = _enabled || loading;
    final fg = variant == AppButtonVariant.primary
        ? (active ? AppColors.textOnPrimary : AppColors.textMuted)
        : (active ? AppColors.primaryDark : AppColors.textMuted);

    final content = loading
        ? SizedBox(
            height: 20,
            width: 20,
            child: CircularProgressIndicator(strokeWidth: 2.2, color: fg),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 20, color: fg),
                const SizedBox(width: AppSpacing.sm),
              ],
              Flexible(
                child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppTextStyles.button.copyWith(color: fg)),
              ),
            ],
          );

    final radius = BorderRadius.circular(AppRadius.md);
    final Widget button;
    if (variant == AppButtonVariant.primary) {
      button = DecoratedBox(
        decoration: BoxDecoration(
          gradient: active ? AppColors.gradientPrimary : null,
          color: active ? null : AppColors.border,
          borderRadius: radius,
          boxShadow: _enabled ? AppColors.neonGlow : null,
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: radius,
            splashColor: AppColors.primaryDark.withValues(alpha: 0.25),
            highlightColor: AppColors.primaryDark.withValues(alpha: 0.15),
            onTap: _enabled ? onPressed : null,
            child: _body(content),
          ),
        ),
      );
    } else if (variant == AppButtonVariant.secondary) {
      button = Material(
        color: active ? AppColors.primaryLight : AppColors.background,
        borderRadius: radius,
        child: InkWell(
          borderRadius: radius,
          onTap: _enabled ? onPressed : null,
          child: _body(content),
        ),
      );
    } else {
      button = Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: radius,
          onTap: _enabled ? onPressed : null,
          child: _body(content),
        ),
      );
    }

    final pressable = Pressable(enabled: _enabled, child: button);
    return expand ? SizedBox(width: double.infinity, child: pressable) : pressable;
  }

  Widget _body(Widget content) => ConstrainedBox(
        constraints: BoxConstraints(minHeight: AppTheme.controlHeight, minWidth: variant == AppButtonVariant.text ? 0 : 64),
        child: Padding(
          // Two buttons side by side in a card on a 360 px phone must still show their full names.
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          child: Center(widthFactor: 1, child: content),
        ),
      );
}
