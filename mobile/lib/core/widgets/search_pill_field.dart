import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

/// Pill search bar: search icon, hint, and an optional blue filter button.
/// Used on Home (routes to Search) and on the Search screen (live filter).
class SearchPillField extends StatelessWidget {
  const SearchPillField({
    super.key,
    this.controller,
    this.hintText = 'Search by city...',
    this.onTap,
    this.onSubmitted,
    this.readOnly = false,
    this.onFilterTap,
  });

  final TextEditingController? controller;
  final String hintText;
  final VoidCallback? onTap;
  final ValueChanged<String>? onSubmitted;
  final bool readOnly;

  /// When set, a round filter button is shown at the end of the bar.
  final VoidCallback? onFilterTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        border: Border.all(color: AppColors.border),
        boxShadow: AppColors.cardShadow,
      ),
      child: TextField(
        controller: controller,
        readOnly: readOnly,
        onTap: onTap,
        onSubmitted: onSubmitted,
        textInputAction: TextInputAction.search,
        decoration: InputDecoration(
          hintText: hintText,
          prefixIcon: const Icon(Icons.search_rounded, color: AppColors.primary),
          suffixIcon: onFilterTap == null
              ? null
              : Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Material(
                    color: AppColors.primary,
                    shape: const CircleBorder(),
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: onFilterTap,
                      child: const Icon(Icons.tune_rounded, color: AppColors.textOnPrimary, size: 20),
                    ),
                  ),
                ),
          border: InputBorder.none,
          enabledBorder: InputBorder.none,
          focusedBorder: InputBorder.none,
          filled: false,
          contentPadding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
        ),
      ),
    );
  }
}
