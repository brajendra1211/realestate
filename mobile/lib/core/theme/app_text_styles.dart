import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_colors.dart';

/// One type scale, one family (Inter). Screens should use `AppText(variant: …)`
/// or `Theme.of(context).textTheme` and never set font size/family by hand.
class AppTextStyles {
  AppTextStyles._();

  static TextStyle _inter(double size, FontWeight w, double lineHeight, Color color) =>
      GoogleFonts.inter(fontSize: size, fontWeight: w, height: lineHeight / size, color: color);

  static TextStyle get display => _inter(26, FontWeight.w700, 32, AppColors.textPrimary);
  static TextStyle get h1 => _inter(22, FontWeight.w700, 28, AppColors.textPrimary);
  static TextStyle get h2 => _inter(18, FontWeight.w700, 24, AppColors.textPrimary);
  static TextStyle get h3 => _inter(16, FontWeight.w600, 22, AppColors.textPrimary);
  static TextStyle get body => _inter(14, FontWeight.w400, 20, AppColors.textSecondary);
  static TextStyle get bodyBold => _inter(14, FontWeight.w600, 20, AppColors.textPrimary);
  static TextStyle get caption => _inter(13, FontWeight.w400, 18, AppColors.textSecondary);
  static TextStyle get small => _inter(12, FontWeight.w500, 16, AppColors.textSecondary);
  static TextStyle get price => _inter(18, FontWeight.w800, 24, AppColors.primaryDark);
  static TextStyle get button => _inter(15, FontWeight.w600, 20, AppColors.textOnPrimary);

  /// Material text roles mapped onto the scale, so every built-in widget
  /// (AppBar, ListTile, TextField, …) follows the same system.
  static TextTheme get textTheme => TextTheme(
        displayLarge: display,
        displayMedium: display,
        displaySmall: h1,
        headlineLarge: h1,
        headlineMedium: h1,
        headlineSmall: h2,
        titleLarge: h2,
        titleMedium: h3,
        titleSmall: bodyBold,
        bodyLarge: body,
        bodyMedium: body,
        bodySmall: caption.copyWith(color: AppColors.textSecondary),
        labelLarge: button.copyWith(fontSize: 15),
        labelMedium: small,
        labelSmall: small,
      );
}
