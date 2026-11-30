import 'package:flutter/material.dart';

import '../theme/app_text_styles.dart';

enum AppTextVariant { display, h1, h2, h3, body, bodyBold, caption, small, price, button }

/// Text that always uses the design-system scale. Only the colour (and the
/// usual layout props) can be overridden — never the size or font.
class AppText extends StatelessWidget {
  const AppText(
    this.data, {
    super.key,
    this.variant = AppTextVariant.body,
    this.color,
    this.align,
    this.maxLines,
    this.overflow,
    this.softWrap,
  });

  final String data;
  final AppTextVariant variant;
  final Color? color;
  final TextAlign? align;
  final int? maxLines;
  final TextOverflow? overflow;
  final bool? softWrap;

  static TextStyle styleOf(AppTextVariant v) {
    switch (v) {
      case AppTextVariant.display:
        return AppTextStyles.display;
      case AppTextVariant.h1:
        return AppTextStyles.h1;
      case AppTextVariant.h2:
        return AppTextStyles.h2;
      case AppTextVariant.h3:
        return AppTextStyles.h3;
      case AppTextVariant.body:
        return AppTextStyles.body;
      case AppTextVariant.bodyBold:
        return AppTextStyles.bodyBold;
      case AppTextVariant.caption:
        return AppTextStyles.caption;
      case AppTextVariant.small:
        return AppTextStyles.small;
      case AppTextVariant.price:
        return AppTextStyles.price;
      case AppTextVariant.button:
        return AppTextStyles.button;
    }
  }

  @override
  Widget build(BuildContext context) {
    final base = styleOf(variant);
    return Text(
      data,
      style: color == null ? base : base.copyWith(color: color),
      textAlign: align,
      maxLines: maxLines,
      overflow: overflow ?? (maxLines != null ? TextOverflow.ellipsis : null),
      softWrap: softWrap,
    );
  }
}
