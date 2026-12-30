import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/property_type_options.dart';
import 'app_bottom_sheet.dart';
import 'property_type_sections.dart';

// Only icons that are already in the released app (see test/released_icons.txt).
const kPropertyTypeIcons = <String, IconData>{
  'APARTMENT': Icons.apartment_rounded,
  'BUILDER_FLOOR': Icons.layers_rounded,
  'INDEPENDENT_HOUSE': Icons.home_rounded,
  'VILLA': Icons.villa_rounded,
  'FARM_HOUSE': Icons.holiday_village_rounded,
  'PENTHOUSE': Icons.domain_rounded,
  'DUPLEX': Icons.home_work_outlined,
  'PG': Icons.bed_rounded,
  'PLOT': Icons.square_foot_rounded,
  'LAND': Icons.landscape_rounded,
  'BUSINESS_SETUP': Icons.domain_rounded,
  'OFFICE': Icons.business_center_rounded,
  'SHOP': Icons.storefront_rounded,
  'CAFE_RESTAURANT': Icons.storefront_outlined,
  'WAREHOUSE': Icons.corporate_fare_rounded,
};

/// The owner's property type picker: looks like a form field and opens a bottom sheet.
class PropertyTypeField extends StatelessWidget {
  const PropertyTypeField({super.key, required this.value, required this.onChanged});

  final String? value;
  final ValueChanged<String> onChanged;

  Future<void> _pick(BuildContext context) async {
    FocusScope.of(context).unfocus();
    final chosen = propertyTypeChoice(value);
    final picked = await showAppBottomSheet<String>(
      context: context,
      title: 'Property type',
      useRootNavigator: true,
      builder: (ctx) => ListView(
        shrinkWrap: true,
        // Keeps the last row above the phone's navigation buttons.
        padding: const EdgeInsets.all(AppSpacing.md).add(EdgeInsets.only(bottom: MediaQuery.viewPaddingOf(ctx).bottom)),
        children: [
          for (final section in kPropertyTypeSections) ...[
            PropertyTypeHeading(section.$1),
            for (final option in section.$2)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: Material(
                  color: option.$2 == chosen ? AppColors.primaryLight : AppColors.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    side: BorderSide(color: option.$2 == chosen ? AppColors.primary : AppColors.border),
                  ),
                  child: ListTile(
                    visualDensity: VisualDensity.compact,
                    leading: Icon(kPropertyTypeIcons[option.$2], color: AppColors.primaryDark),
                    title: Text(option.$1, style: AppTextStyles.bodyBold),
                    trailing: option.$2 == chosen ? const Icon(Icons.check_circle, color: AppColors.primary) : null,
                    onTap: () => Navigator.of(ctx).pop(option.$2),
                  ),
                ),
              ),
          ],
        ],
      ),
    );
    if (picked != null) onChanged(picked);
  }

  @override
  Widget build(BuildContext context) {
    final selected = kPropertyTypeOptions.where((o) => o.$2 == propertyTypeChoice(value)).firstOrNull;
    return InkWell(
      onTap: () => _pick(context),
      borderRadius: BorderRadius.circular(AppRadius.md),
      child: InputDecorator(
        decoration: const InputDecoration(labelText: 'Property type', suffixIcon: Icon(Icons.arrow_drop_down)),
        child: Text(selected?.$1 ?? 'Select type', style: AppTextStyles.h3, overflow: TextOverflow.ellipsis),
      ),
    );
  }
}
