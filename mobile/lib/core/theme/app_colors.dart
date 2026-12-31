import 'package:flutter/material.dart';

/// Colour tokens, taken from the Pronesto logo: night navy, neon cyan and deep blue on a light canvas.
///
/// Every colour in the UI comes from here — no hex values or `Colors.*` in screens.
class AppColors {
  AppColors._();

  // ── Brand ────────────────────────────────────────────────────────────────
  static const Color primary = Color(0xFF1480D8); // icons, active tabs, switches
  static const Color primaryNeon = Color(0xFF43D9EC); // the logo's cyan: accents on night surfaces
  static const Color primaryDark = Color(0xFF0B56BE); // links, prices, pressed
  static const Color primaryLight = Color(0xFFE4F3FD); // chips, icon tiles, selected

  // ── Night (headers, splash, hero cards) ──────────────────────────────────
  static const Color night = Color(0xFF0B2135);
  static const Color nightDeep = Color(0xFF06131F);
  static const Color nightRaised = Color(0xFF15344F); // tiles and fields on night
  static const Color onNight = Color(0xFFFFFFFF);
  static const Color onNightMuted = Color(0xFFA9C0D4);
  static const Color nightLine = Color(0x2E6FC3DE); // blueprint lines

  // ── Surfaces ─────────────────────────────────────────────────────────────
  static const Color background = Color(0xFFF3F7FB);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color border = Color(0xFFE0E9F2);

  // ── Text ─────────────────────────────────────────────────────────────────
  static const Color textPrimary = Color(0xFF0B1F33);
  static const Color textSecondary = Color(0xFF4C6178);
  static const Color textMuted = Color(0xFF8496A9);
  static const Color textOnPrimary = Color(0xFFFFFFFF);

  // ── Status ───────────────────────────────────────────────────────────────
  static const Color success = Color(0xFF12B981);
  static const Color warning = Color(0xFFF7A823); // small badges only
  static const Color error = Color(0xFFF0475F);

  /// Darker text shades for use on the tinted status backgrounds (keeps WCAG AA contrast).
  static const Color successDark = Color(0xFF0A7551);
  static const Color warningDark = Color(0xFF8A5A00);
  static const Color errorDark = Color(0xFFBE1E3C);

  // ── Gradients & glow ─────────────────────────────────────────────────────
  /// The logo's letters: cyan-blue at the top, deep blue at the bottom.
  static const LinearGradient gradientPrimary = LinearGradient(
    colors: [Color(0xFF1A93DE), primaryDark],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const LinearGradient gradientNight = LinearGradient(
    colors: [Color(0xFF123552), night, nightDeep],
    stops: [0, 0.45, 1],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  /// The five clay cards after a QR scan: the plain face (dark text on it) and the darker side of the slab.
  static const List<Color> clayBlue = [Color(0xFF56B2FF), Color(0xFF1563D6)];
  static const List<Color> clayGreen = [Color(0xFF9BE23C), Color(0xFF4A9A14)];
  static const List<Color> clayRed = [Color(0xFFFF8A74), Color(0xFFD8341C)];
  static const List<Color> clayPurple = [Color(0xFFB99CFF), Color(0xFF6A3FDD)];
  static const List<Color> clayYellow = [Color(0xFFFFD24A), Color(0xFFB97A00)];

  /// Glow under the main button and the raised tab; use sparingly.
  static const List<BoxShadow> neonGlow = [
    BoxShadow(color: Color(0x401480D8), blurRadius: 18, offset: Offset(0, 8)),
  ];

  /// Soft navy card shadow.
  static const List<BoxShadow> cardShadow = [
    BoxShadow(color: Color(0x0F0B2A45), blurRadius: 20, offset: Offset(0, 8)),
  ];

  static const Color scrimDark = Color(0x66061320);
}
