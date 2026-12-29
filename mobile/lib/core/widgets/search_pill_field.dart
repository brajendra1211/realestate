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
    this.filterCount = 0,
  });

  final TextEditingController? controller;
  final String hintText;
  final VoidCallback? onTap;
  final ValueChanged<String>? onSubmitted;
  final bool readOnly;

  /// When set, a round filter button is shown at the end of the bar.
  final VoidCallback? onFilterTap;

  /// How many filters are on; shown on the filter button.
  final int filterCount;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md + 2),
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
              : IconButton(
                  onPressed: onFilterTap,
                  tooltip: 'Filters',
                  icon: Badge(
                    isLabelVisible: filterCount > 0,
                    label: Text('$filterCount'),
                    backgroundColor: AppColors.primaryDark,
                    child: const Icon(Icons.tune, color: AppColors.primaryDark),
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
