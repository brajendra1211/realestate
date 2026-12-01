import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_colors.dart';

/// One type scale, one family (Inter). Screens should use `AppText(variant: …)`
/// or `Theme.of(context).textTheme` and never set font size/family by hand.
class AppTextStyles {
  AppTextStyles._();

  static TextStyle _inter(double size, FontWeight w, double lineHeight, Color color) =>
      GoogleFonts.inter(fontSize: size, fontWeight: w, height: lineHeight / size, color: color);

  static TextStyle get display => _inter(28, FontWeight.w700, 34, AppColors.textPrimary);
  static TextStyle get h1 => _inter(24, FontWeight.w700, 30, AppColors.textPrimary);
  static TextStyle get h2 => _inter(20, FontWeight.w600, 26, AppColors.textPrimary);
  static TextStyle get h3 => _inter(17, FontWeight.w600, 22, AppColors.textPrimary);
  static TextStyle get body => _inter(15, FontWeight.w400, 22, AppColors.textSecondary);
  static TextStyle get bodyBold => _inter(15, FontWeight.w600, 22, AppColors.textPrimary);
  static TextStyle get caption => _inter(13, FontWeight.w400, 18, AppColors.textSecondary);
  static TextStyle get small => _inter(11, FontWeight.w500, 14, AppColors.textSecondary);
  static TextStyle get price => _inter(20, FontWeight.w700, 26, AppColors.primaryDark);
  static TextStyle get button => _inter(16, FontWeight.w600, 20, AppColors.textOnPrimary);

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
