import 'package:flutter/material.dart';

/// Colour tokens — "Light Blue / Neon Blue" design system.
///
/// Use the new names (primary, primaryNeon, surface, border, text*…) in all new UI.
/// The legacy names at the bottom (gold*, primaryNavy, divider, …) are kept as
/// aliases so older screens keep compiling while they are migrated; they all
/// resolve to the new palette and are removed in the CP-6 sweep.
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
    BoxShadow(color: Color(0x5900C2FF), blurRadius: 16, offset: Offset(0, 6)),
  ];

  /// Soft card shadow (#1E88FF at 8%, blur 12).
  static const List<BoxShadow> cardShadow = [
    BoxShadow(color: Color(0x141E88FF), blurRadius: 12, offset: Offset(0, 4)),
  ];

  // ── Legacy aliases (to be removed in CP-6) ──────────────────────────────
  static const Color primaryNavy = textPrimary;
  static const Color navyLight = primaryDark;
  static const Color charcoal = textPrimary;
  static const Color gold = primary;
  static const Color goldLight = primaryLight;
  static const Color goldSoft = primary;
  static const Color goldDark = primaryDark;
  static const Color surfaceAlt = primaryLight;
  static const Color divider = border;
  static const Color textOnGold = textOnPrimary;
  static const Color danger = error;
  static const Color neonCyan = primaryNeon;
  static const Color neonBlue = primary;
  static const Color neonLine = Color(0x3300C2FF);
  static const LinearGradient heroGradient = gradientPrimary;
  static const List<BoxShadow> heroGlow = neonGlow;
  static const Color saleTag = primary;
  static const Color rentTag = primaryDark;

  /// Still used for BEST VALUE / Pro badges until those are re-skinned.
  static const Color accentGold = Color(0xFFEFBD48);
  static const Color neonGreen = Color(0xFF00C46A);
  static const Color neonViolet = Color(0xFF8B5CFF);
  static const Color neonMagenta = Color(0xFFFF2BD6);
}
