import 'package:flutter/material.dart';

/// Colour tokens — "Light Blue / Neon Blue" design system.
///
/// Every colour in the UI comes from here — no hex values or `Colors.*` in screens.
class AppColors {
  AppColors._();

  // ── Brand ────────────────────────────────────────────────────────────────
  static const Color primary = Color(0xFF1E88FF); // buttons, active tabs, links
  static const Color primaryNeon = Color(0xFF00C2FF); // highlights, glows, indicators
  static const Color primaryDark = Color(0xFF0A5BD6); // pressed, price, headers
  static const Color primaryLight = Color(0xFFE6F4FF); // chips, selected, focus bg

  // ── Surfaces ─────────────────────────────────────────────────────────────
  static const Color background = Color(0xFFF5FAFF);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color border = Color(0xFFD6E8FA);

  // ── Text ─────────────────────────────────────────────────────────────────
  static const Color textPrimary = Color(0xFF0B1B33);
  static const Color textSecondary = Color(0xFF4A5D78);
  static const Color textMuted = Color(0xFF8A9BB4);
  static const Color textOnPrimary = Color(0xFFFFFFFF);

  // ── Status ───────────────────────────────────────────────────────────────
  static const Color success = Color(0xFF16C79A);
  static const Color warning = Color(0xFFFFB020); // small badges only
  static const Color error = Color(0xFFFF4D6A);

  /// Darker text shades for use on the tinted status backgrounds (keeps WCAG AA contrast).
  static const Color successDark = Color(0xFF0B7A5E);
  static const Color warningDark = Color(0xFF8A5A00);
  static const Color errorDark = Color(0xFFC21F3E);

  // ── Gradients & glow ─────────────────────────────────────────────────────
  static const LinearGradient gradientPrimary = LinearGradient(
    colors: [primary, primaryDark],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  /// The only place the cyan neon end is used: the launch animation.
  static const LinearGradient gradientSplash = LinearGradient(
    colors: [primary, primaryNeon],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const LinearGradient gradientSoft = LinearGradient(
    colors: [primaryLight, background],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  /// Neon glow: use sparingly (primary CTA, active tab, featured badge).
  static const List<BoxShadow> neonGlow = [
    BoxShadow(color: Color(0x331E88FF), blurRadius: 14, offset: Offset(0, 5)),
  ];

  /// Soft card shadow (#1E88FF at 8%, blur 12).
  static const List<BoxShadow> cardShadow = [
    BoxShadow(color: Color(0x141E88FF), blurRadius: 12, offset: Offset(0, 4)),
  ];

  // ── Overlays & shadows ───────────────────────────────────────────────────
  static const Color shadowBlue = Color(0x141E88FF);
  static const Color scrimDark = Color(0x550B1B33);
  static const Color glassWhite = Color(0x33FFFFFF);
}
