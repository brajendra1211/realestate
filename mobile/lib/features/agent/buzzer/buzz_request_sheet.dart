import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';

/// How long a request stays on screen before it goes to the next partner (ride-hailing style).
const kBuzzSeconds = 45;

class BuzzRow {
  const BuzzRow(this.icon, this.text, {this.bold = false});
  final IconData icon;
  final String text;
  final bool bold;
}

/// A ride-request style card (Rapido / Ola / Uber): big value up top, a 45-second countdown ring and bar,
/// the details as short icon rows, then Skip and Accept. Used for both owner requests and buyer leads.
class BuzzRequestSheet extends StatelessWidget {
  const BuzzRequestSheet({
    super.key,
    required this.accent,
    required this.badge,
    required this.title,
    required this.secondsLeft,
    required this.acceptLabel,
    required this.onAccept,
    required this.onSkip,
    this.skipLabel = 'Skip',
    this.subtitle,
    this.imageUrl,
    this.bigValue,
    this.bigLabel,
    this.rows = const [],
    this.extra,
    this.footnote,
    this.busy = false,
    this.moreWaiting = 0,
  });

  final Color accent;
  final String badge;
  final String title;
  final String? subtitle;
  final String? imageUrl;
  final String? bigValue;
  final String? bigLabel;
  final List<BuzzRow> rows;
  final Widget? extra;
  final String? footnote;
  final int secondsLeft;
  final String acceptLabel;
  final String skipLabel;
  final bool busy;
  final int moreWaiting;
  final VoidCallback onAccept;
  final VoidCallback onSkip;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final frac = (secondsLeft / kBuzzSeconds).clamp(0.0, 1.0);
    const topRadius = BorderRadius.vertical(top: Radius.circular(AppRadius.xl));
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: topRadius,
        boxShadow: [BoxShadow(color: AppColors.scrimDark, blurRadius: 28, offset: Offset(0, -6))],
      ),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: topRadius,
              child: LinearProgressIndicator(value: frac, minHeight: 6, color: accent, backgroundColor: accent.withValues(alpha: 0.15)),
            ),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(AppSpacing.s20, AppSpacing.md, AppSpacing.s20, AppSpacing.s12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: 5),
                            decoration: BoxDecoration(color: accent.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(AppRadius.pill)),
                            child: Text(badge, style: t.labelSmall?.copyWith(fontWeight: FontWeight.w800, letterSpacing: 0.8, color: AppColors.textPrimary)),
                          ),
                        ),
                        const Spacer(),
                        SizedBox(
                          width: 48,
                          height: 48,
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              SizedBox(width: 48, height: 48, child: CircularProgressIndicator(value: frac, strokeWidth: 4, color: accent, backgroundColor: accent.withValues(alpha: 0.15))),
                              Text('$secondsLeft', style: t.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                            ],
                          ),
                        ),
                      ],
                    ),
                    if (bigValue != null) ...[
                      const SizedBox(height: AppSpacing.s12),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(bigValue!, style: t.headlineMedium?.copyWith(fontWeight: FontWeight.w900, color: AppColors.textPrimary)),
                          if (bigLabel != null) ...[
                            const SizedBox(width: AppSpacing.sm),
                            Padding(padding: const EdgeInsets.only(bottom: AppSpacing.xs), child: Text(bigLabel!, style: t.bodySmall)),
                          ],
                        ],
                      ),
                    ],
                    const SizedBox(height: AppSpacing.sm),
                    Text(title, style: t.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                    if (subtitle != null && subtitle!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(subtitle!, style: t.bodyMedium)),
                    if (imageUrl != null) ...[
                      const SizedBox(height: AppSpacing.s12),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(AppRadius.md),
                        child: Image.network(
                          imageUrl!,
                          width: double.infinity,
                          height: 130,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const SizedBox.shrink(),
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.s12),
                    for (final r in rows)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(r.icon, size: 20, color: accent),
                            const SizedBox(width: AppSpacing.s12),
                            Expanded(child: Text(r.text, style: t.bodyMedium?.copyWith(fontWeight: r.bold ? FontWeight.w800 : FontWeight.w500))),
                          ],
                        ),
                      ),
                    ?extra,
                    if (footnote != null) ...[
                      const SizedBox(height: AppSpacing.sm),
                      Text(footnote!, style: AppTextStyles.small),
                    ],
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.s20, AppSpacing.xs, AppSpacing.s20, AppSpacing.md),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Expanded(
                        flex: 2,
                        child: OutlinedButton(
                          onPressed: busy ? null : onSkip,
                          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(54), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md))),
                          child: Text(skipLabel),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.s12),
                      Expanded(
                        flex: 3,
                        child: FilledButton(
                          onPressed: busy ? null : onAccept,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(54),
                            backgroundColor: accent,
                            foregroundColor: AppColors.textOnPrimary,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
                            textStyle: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w800),
                          ),
                          child: Text(busy ? 'Accepting…' : acceptLabel),
                        ),
                      ),
                    ],
                  ),
                  if (moreWaiting > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: AppSpacing.sm),
                      child: Text('+$moreWaiting more waiting', style: t.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
