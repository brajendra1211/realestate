/// Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40.
class AppSpacing {
  AppSpacing._();

  static const double xs = 4;
  static const double sm = 8;
  static const double s12 = 12;
  static const double md = 16;
  static const double s20 = 20;
  static const double lg = 24;
  static const double xl = 32;
  static const double xxl = 40;

  /// Horizontal screen padding: 16 on phones, 24 on tablet/web widths.
  static const double screenH = 16;
  static const double screenHWide = 24;
  static double screenPadding(double width) => width >= 600 ? screenHWide : screenH;
}

/// Corner radii: sm 10, md 14, lg 20, xl 28, pill 999.
class AppRadius {
  AppRadius._();

  static const double sm = 10;
  static const double md = 14;
  static const double lg = 20;
  static const double xl = 28;
  static const double pill = 999;
}
