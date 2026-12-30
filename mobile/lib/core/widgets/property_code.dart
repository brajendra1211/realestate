import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// A property's code (PROP-NOI-2026-1001); a tap copies it.
class PropertyCode extends StatelessWidget {
  const PropertyCode(this.code, {super.key});

  final String code;

  /// Its height; the text part grows with the user's text size.
  static double heightOf(BuildContext context) => 16 + 16 * MediaQuery.textScalerOf(context).scale(1);

  @override
  Widget build(BuildContext context) => FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Tooltip(
          message: 'Copy property code',
          child: Material(
            color: AppColors.primaryLight,
            borderRadius: BorderRadius.circular(AppRadius.sm),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () {
                Clipboard.setData(ClipboardData(text: code));
                ScaffoldMessenger.of(context)
                  ..hideCurrentSnackBar()
                  ..showSnackBar(SnackBar(content: Text('Property code $code copied')));
              },
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(code, style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w700, color: AppColors.primaryDark, letterSpacing: 0.3)),
                    const SizedBox(width: AppSpacing.sm),
                    const Icon(Icons.copy, size: 14, color: AppColors.primaryDark),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
}
