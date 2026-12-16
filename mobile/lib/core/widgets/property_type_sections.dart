import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/property_type_options.dart';

/// "RESIDENTIAL" / "COMMERCIAL" line above each section of a property type list.
class PropertyTypeHeading extends StatelessWidget {
  const PropertyTypeHeading(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        child: Text(title.toUpperCase(), style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w800, letterSpacing: 0.8)),
      );
}

/// Dropdown items for a property type: the two sections, headings not selectable.
List<DropdownMenuItem<String?>> propertyTypeDropdownItems({String? anyLabel}) => [
      if (anyLabel != null) DropdownMenuItem<String?>(value: null, child: Text(anyLabel)),
      for (final section in kPropertyTypeSections) ...[
        DropdownMenuItem<String?>(value: 'HEADING_${section.$1}', enabled: false, child: PropertyTypeHeading(section.$1)),
        for (final t in section.$2) DropdownMenuItem<String?>(value: t.$2, child: Text(t.$1, overflow: TextOverflow.ellipsis)),
      ],
    ];
