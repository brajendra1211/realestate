import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_colors.dart';

/// One type scale, one family (Plus Jakarta Sans, the same as the website). Screens should use
/// `AppText(variant: …)` or `Theme.of(context).textTheme` and never set font size/family by hand.
class AppTextStyles {
  AppTextStyles._();

  static TextStyle _jakarta(double size, FontWeight w, double lineHeight, Color color, [double spacing = 0]) =>
      GoogleFonts.plusJakartaSans(fontSize: size, fontWeight: w, height: lineHeight / size, color: color, letterSpacing: spacing);

  static TextStyle get display => _jakarta(28, FontWeight.w800, 34, AppColors.textPrimary, -0.6);
  static TextStyle get h1 => _jakarta(22, FontWeight.w800, 28, AppColors.textPrimary, -0.4);
  static TextStyle get h2 => _jakarta(18, FontWeight.w700, 24, AppColors.textPrimary, -0.3);
  static TextStyle get h3 => _jakarta(16, FontWeight.w700, 22, AppColors.textPrimary, -0.2);
  static TextStyle get body => _jakarta(14, FontWeight.w400, 21, AppColors.textSecondary);
  static TextStyle get bodyBold => _jakarta(14, FontWeight.w700, 20, AppColors.textPrimary);
  static TextStyle get caption => _jakarta(13, FontWeight.w500, 18, AppColors.textSecondary);
  static TextStyle get small => _jakarta(12, FontWeight.w500, 16, AppColors.textSecondary);
  static TextStyle get price => _jakarta(19, FontWeight.w800, 24, AppColors.textPrimary, -0.4);
  static TextStyle get button => _jakarta(15, FontWeight.w700, 20, AppColors.textOnPrimary);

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
        bodyLarge: _jakarta(16, FontWeight.w600, 22, AppColors.textPrimary), // what is typed into a field
        bodyMedium: body,
        bodySmall: caption,
        labelLarge: button,
        labelMedium: small,
        labelSmall: small,
      );
}
