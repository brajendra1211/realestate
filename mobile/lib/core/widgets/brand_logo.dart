import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../config/app_brand.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// The Pronesto logo, traced from the brand image and drawn in code: sharp at any size, and it can reach
/// installed apps in a patch (a patch cannot add image files).
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, required this.height, this.onLight = false, this.progress = 1, this.shine = 0, this.glow = false});

  final double height;

  /// Navy + blue version for white surfaces. The default is the original (silver + neon) for night surfaces.
  final bool onLight;

  /// 0..1: how much of the strokes is drawn (the splash draws the logo like a blueprint).
  final double progress;

  /// 0..1: where the light sweeping over the finished logo is. 0 and 1 are off the logo.
  final double shine;
  final bool glow;

  static const double _aspect = 1307 / 359;

  @override
  Widget build(BuildContext context) {
    if (AppBrand.name.toUpperCase() != 'PRONESTO') {
      return Text(AppBrand.name, style: AppTextStyles.h1.copyWith(color: onLight ? AppColors.textPrimary : AppColors.onNight));
    }
    return Semantics(
      label: AppBrand.name,
      image: true,
      child: CustomPaint(
        size: Size(height * _aspect, height),
        painter: _LogoPainter(onLight: onLight, progress: progress, shine: shine, glow: glow),
      ),
    );
  }
}

/// The short mark for tight places: the logo's roof over the P of Pronesto.
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 28, this.onLight = false});

  final double size;
  final bool onLight;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: CustomPaint(size: Size.square(size), painter: _MarkPainter(onLight, 1)),
      );
}

/// Loading: the mark draws itself over and over.
class BrandLoader extends StatefulWidget {
  const BrandLoader({super.key});

  @override
  State<BrandLoader> createState() => _BrandLoaderState();
}

class _BrandLoaderState extends State<BrandLoader> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Center(
        child: Semantics(
          label: 'Loading',
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: AnimatedBuilder(
              animation: _c,
              builder: (context, _) => Opacity(
                // Drawn by two thirds of the loop, then it fades and starts again.
                opacity: (1 - (_c.value - 0.8) / 0.2).clamp(0.0, 1.0),
                child: CustomPaint(size: const Size.square(56), painter: _MarkPainter(true, Curves.easeInOutCubic.transform((_c.value / 0.66).clamp(0.0, 1.0)))),
              ),
            ),
          ),
        ),
      );
}

const _proOuter = [Color(0xFFC3C8CD), Color(0xFFFFFFFF)];
const _proInner = [Color(0xFFFFFFFF), Color(0xFFEDEFF1), Color(0xFFAEB9C2)];
const _nestOuter = [Color(0xFF2AA6C4), Color(0xFF43D9EC), Color(0xFF22B4DE)];
const _nestInner = [Color(0xFF80EBF9), Color(0xFF379ACB), Color(0xFF1262C4)];
const _roofOuter = [Color(0xFF30B6CC), Color(0xFF3FD5EA)];
const _roofInner = [Color(0xFFA6F4FB), Color(0xFF58BFDA), Color(0xFF2464AC)];
const _inkLight = [Color(0xFF16395A), Color(0xFF081B2E)];
const _blueLight = [Color(0xFF17B5DB), Color(0xFF1487D6), Color(0xFF0B56BE)];

ui.Shader _vertical(double y1, double y2, List<Color> c) => ui.Gradient.linear(
      Offset(0, y1),
      Offset(0, y2),
      c,
      [for (var i = 0; i < c.length; i++) i / (c.length - 1)],
    );

/// The part of [path] drawn at [t] (0..1), every line starting together.
Path _drawn(Path path, double t) {
  if (t >= 1) return path;
  final out = Path();
  for (final m in path.computeMetrics()) {
    out.addPath(m.extractPath(0, m.length * t), Offset.zero);
  }
  return out;
}

class _LogoPainter extends CustomPainter {
  _LogoPainter({required this.onLight, required this.progress, required this.shine, required this.glow});

  final bool onLight;
  final double progress;
  final double shine;
  final bool glow;

  // Coordinates are the pixels of the original 1600 x 796 brand image.
  static final Path _pro = Path()
    ..moveTo(170, 554.4)
    ..lineTo(170, 398)
    ..lineTo(223.9, 398)
    ..arcToPoint(const Offset(223.9, 484), radius: const Radius.circular(43))
    ..lineTo(170, 484)
    ..moveTo(321.5, 554.4)
    ..lineTo(321.5, 398)
    ..lineTo(375.2, 398)
    ..arcToPoint(const Offset(375.2, 484), radius: const Radius.circular(43))
    ..lineTo(321.5, 484)
    ..moveTo(376.5, 484)
    ..lineTo(419.3, 554.4)
    ..addOval(Rect.fromCircle(center: const Offset(551.2, 476), radius: 78.1))
    ..addOval(Rect.fromCircle(center: const Offset(1351.3, 476), radius: 78.1));

  static final Path _nest = Path()
    ..moveTo(683, 554.4)
    ..lineTo(683, 398)
    ..lineTo(787.3, 554.4)
    ..lineTo(787.3, 398)
    ..moveTo(841.7, 398)
    ..lineTo(928.3, 398)
    ..moveTo(841.7, 476)
    ..lineTo(916.3, 476)
    ..moveTo(841.7, 554.4)
    ..lineTo(928.3, 554.4)
    ..moveTo(1073.3, 398)
    ..lineTo(1022, 398)
    ..arcToPoint(const Offset(1022, 476), radius: const Radius.circular(39), clockwise: false)
    ..lineTo(1034.9, 476)
    ..arcToPoint(const Offset(1034.9, 554.4), radius: const Radius.circular(39.2))
    ..lineTo(984, 554.4)
    ..moveTo(1122.3, 398)
    ..lineTo(1224, 398)
    ..moveTo(1173, 398)
    ..lineTo(1173, 554.4);

  static final Path _roof = Path()
    ..moveTo(665.3, 346)
    ..lineTo(863.3, 242.5)
    ..lineTo(1061.7, 346)
    ..moveTo(1004.4, 316.2)
    ..lineTo(1099, 266.8)
    ..lineTo(1245.7, 346);

  static final Path _eaves = Path()
    ..moveTo(695, 356.5)
    ..lineTo(863.3, 268.3)
    ..lineTo(1032, 356.5)
    ..moveTo(1041.7, 323.3)
    ..lineTo(1099, 293.3)
    ..lineTo(1221.7, 358);

  static const _panes = [Offset(844, 303.3), Offset(867, 303.3), Offset(844, 325), Offset(867, 325)];

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.height / 359);
    canvas.translate(-146, -219);

    Paint stroke(double w, ui.Shader s, [StrokeJoin join = StrokeJoin.round]) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = join
      ..strokeMiterLimit = 6
      ..strokeWidth = w
      ..shader = s;

    // The roof is drawn first, then the letters, then the window lights up.
    double part(double from, double to) => Curves.easeInOutCubic.transform(((progress - from) / (to - from)).clamp(0.0, 1.0));
    final roof = _drawn(_roof, part(0, 0.55));
    final letters = part(0.25, 0.9);
    final pro = _drawn(_pro, letters);
    final nest = _drawn(_nest, letters);
    final late = part(0.75, 1);

    if (glow) {
      final halo = Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = 30
        ..color = AppColors.primaryNeon.withValues(alpha: 0.45 * late)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 22);
      canvas
        ..drawPath(roof, halo)
        ..drawPath(nest, halo);
    }

    void layer(Path p, double w, double inner, double y1, double y2, List<Color> outer, List<Color> fill, [StrokeJoin join = StrokeJoin.round]) {
      canvas.drawPath(p, stroke(w, _vertical(y1, y2, outer), join));
      if (!onLight) canvas.drawPath(p, stroke(inner, _vertical(y1, y2, fill), join));
    }

    layer(pro, 23.4, 19.4, 386, 566, onLight ? _inkLight : _proOuter, _proInner);
    layer(nest, 23.4, 18.6, 386, 566, onLight ? _blueLight : _nestOuter, _nestInner);
    layer(roof, 22, 17.4, 231, 357, onLight ? _blueLight : _roofOuter, _roofInner, StrokeJoin.miter);

    if (late > 0) {
      canvas.drawPath(
        _eaves,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3.2
          ..color = (onLight ? const Color(0xFF9DB4C8) : const Color(0xFFC9D4DE)).withValues(alpha: 0.75 * late),
      );
      final pane = Paint()..color = (onLight ? const Color(0xFF1487D6) : const Color(0xFF6BD7EA)).withValues(alpha: late);
      for (final o in _panes) {
        canvas.drawRect(o & const Size(16, 16), pane);
      }
    }

    if (shine > 0 && shine < 1) {
      final x = 20 + 1560 * shine;
      Paint light(Color c) => stroke(18, ui.Gradient.linear(Offset(x - 120, 440), Offset(x + 120, 360), [c.withValues(alpha: 0), c, c.withValues(alpha: 0)], [0, 0.5, 1]));
      // Neon over the silver letters, white over the neon ones, so it shows on both.
      canvas
        ..drawPath(pro, light(AppColors.primaryNeon))
        ..drawPath(nest, light(Colors.white))
        ..drawPath(roof, light(Colors.white));
    }
  }

  @override
  bool shouldRepaint(_LogoPainter old) => old.progress != progress || old.shine != shine || old.onLight != onLight || old.glow != glow;
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.onLight, this.progress);

  final bool onLight;
  final double progress;

  static final Path _roof = Path()
    ..moveTo(8, 48)
    ..lineTo(50, 19)
    ..lineTo(92, 48);
  static final Path _p = Path()
    ..moveTo(38, 85)
    ..lineTo(38, 49)
    ..lineTo(52, 49)
    ..arcToPoint(const Offset(52, 71), radius: const Radius.circular(11))
    ..lineTo(38, 71);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    Paint p(double w, double y1, double y2, List<Color> c, StrokeJoin j) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = j
      ..strokeWidth = w
      ..shader = _vertical(y1, y2, c);
    canvas
      ..drawPath(_drawn(_roof, progress), p(10.5, 12, 54, onLight ? _blueLight : _roofInner, StrokeJoin.miter))
      ..drawPath(_drawn(_p, progress), p(9.5, 44, 90, onLight ? _blueLight : _nestInner, StrokeJoin.round));
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.onLight != onLight || old.progress != progress;
}

/// Night surface with the logo's faint construction lines. Used behind every header and hero card.
class BlueprintBackground extends StatelessWidget {
  const BlueprintBackground({super.key, this.child, this.flat = false});

  final Widget? child;

  /// One plain colour, to run on seamlessly from a top bar.
  final bool flat;

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: flat ? const BoxDecoration(color: AppColors.night) : const BoxDecoration(gradient: AppColors.gradientNight),
        child: CustomPaint(painter: const _BlueprintPainter(), child: child),
      );
}

class _BlueprintPainter extends CustomPainter {
  const _BlueprintPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.clipRect(Offset.zero & size);
    final line = Paint()
      ..color = AppColors.nightLine
      ..strokeWidth = 1
      ..style = PaintingStyle.stroke;
    // A house front in outline, anchored to the right edge like on the brand image.
    final u = (size.height * 0.9).clamp(70.0, 190.0);
    final x = size.width - u * 0.62;
    final top = size.height * 0.16;
    final eave = top + u * 0.42;
    for (final d in [0.0, u * 0.09]) {
      canvas.drawPath(
        Path()
          ..moveTo(x - u * 0.85, eave + d)
          ..lineTo(x, top + d)
          ..lineTo(x + u * 0.85, eave + d),
        line,
      );
    }
    for (final dx in [-0.6, -0.52, 0.0, 0.52]) {
      canvas.drawLine(Offset(x + u * dx, 0), Offset(x + u * dx, size.height), line);
    }
    canvas
      ..drawLine(Offset(x - u * 1.6, eave), Offset(size.width, eave), line)
      ..drawLine(Offset(0, size.height * 0.82), Offset(u * 0.9, size.height * 0.82), line)
      ..drawArc(Rect.fromCircle(center: Offset(u * 0.55, size.height * 0.82), radius: u * 0.35), 3.2, 1.5, false, line);
    final w = u * 0.09;
    for (final o in [Offset(x - w * 2.6, eave + w * 1.2), Offset(x - w * 1.35, eave + w * 1.2), Offset(x - w * 2.6, eave + w * 2.45), Offset(x - w * 1.35, eave + w * 2.45)]) {
      canvas.drawRect(o & Size.square(w), line);
    }
  }

  @override
  bool shouldRepaint(_BlueprintPainter old) => false;
}
