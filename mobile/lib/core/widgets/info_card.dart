import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'app_card.dart';

/// One item of a list, the same everywhere: a tinted icon, the name with a badge or amount beside it, short facts
/// one per line, and the actions in a row underneath. Brings its own gap to the next card.
class InfoCard extends StatelessWidget {
  const InfoCard({
    super.key,
    this.icon,
    this.color = AppColors.primaryDark,
    this.leading,
    required this.title,
    this.trailing,
    this.facts = const [],
    this.body,
    this.actions = const [],
    this.onTap,
  });

  final IconData? icon;
  final Color color;

  /// Shown in place of the icon (a photo).
  final Widget? leading;
  final String title;
  final Widget? trailing;

  /// Empty and null texts are left out.
  final List<(IconData?, String?)> facts;

  /// Anything longer than a fact, full width between the facts and the actions.
  final Widget? body;
  final List<Widget> actions;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final lead = leading ??
        (icon == null
            ? null
            : Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(AppRadius.md)),
                child: Icon(icon, color: color, size: 24),
              ));
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.s12),
      child: AppCard(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: facts.isEmpty ? CrossAxisAlignment.center : CrossAxisAlignment.start,
              children: [
                if (lead != null) ...[lead, const SizedBox(width: AppSpacing.s12)],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(title, maxLines: 3, overflow: TextOverflow.ellipsis, style: AppTextStyles.h3)),
                          if (trailing != null) ...[const SizedBox(width: AppSpacing.sm), trailing!],
                        ],
                      ),
                      for (final (factIcon, text) in facts)
                        if (text != null && text.trim().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (factIcon != null) ...[
                                  Padding(padding: const EdgeInsets.only(top: 2), child: Icon(factIcon, size: 15, color: AppColors.textMuted)),
                                  const SizedBox(width: 6),
                                ],
                                Expanded(child: Text(text, style: AppTextStyles.caption)),
                              ],
                            ),
                          ),
                    ],
                  ),
                ),
              ],
            ),
            if (body != null) ...[const SizedBox(height: AppSpacing.s12), body!],
            if (actions.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.s12),
              Row(
                children: [
                  for (final (i, a) in actions.indexed) ...[
                    if (i > 0) const SizedBox(width: AppSpacing.sm),
                    Expanded(child: a),
                  ],
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
