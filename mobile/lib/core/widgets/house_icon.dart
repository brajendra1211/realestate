import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// An icon standing in a small house drawn like the logo's roof. Used where a screen has nothing to show.
class HouseIcon extends StatelessWidget {
  const HouseIcon({super.key, required this.icon, this.color = AppColors.primary});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: MediaQuery.disableAnimationsOf(context) ? 1 : 0, end: 1),
        duration: const Duration(milliseconds: 900),
        curve: Curves.easeInOutCubic,
        builder: (context, t, child) => CustomPaint(
          painter: _HousePainter(t, color),
          child: Opacity(opacity: t, child: child),
        ),
        child: SizedBox(
          width: 116,
          height: 100,
          child: Padding(
            padding: const EdgeInsets.only(top: 34),
            child: Icon(icon, size: 34, color: color),
          ),
        ),
      );
}

class _HousePainter extends CustomPainter {
  _HousePainter(this.t, this.color);

  final double t;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    canvas.drawPath(
      Path()
        ..moveTo(w * .2, h * .42)
        ..lineTo(w / 2, h * .16)
        ..lineTo(w * .8, h * .42)
        ..lineTo(w * .8, h * .96)
        ..lineTo(w * .2, h * .96)
        ..close(),
      Paint()..color = color.withValues(alpha: 0.10 * t),
    );
    final roof = Path()
      ..moveTo(w * .06, h * .46)
      ..lineTo(w / 2, h * .08)
      ..lineTo(w * .94, h * .46);
    for (final m in roof.computeMetrics()) {
      canvas.drawPath(
        m.extractPath(0, m.length * t),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..strokeWidth = 5
          ..color = color,
      );
    }
  }

  @override
  bool shouldRepaint(_HousePainter old) => old.t != t || old.color != color;
}
