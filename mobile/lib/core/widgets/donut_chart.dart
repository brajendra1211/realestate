import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

class DonutSegment {
  const DonutSegment(this.label, this.value, this.color);
  final String label;
  final double value;
  final Color color;
}

/// A ring chart: each segment's share of the whole, a caption in the middle and a legend under it (the website's
/// DonutChart). A zero total draws a grey ring.
class DonutChart extends StatelessWidget {
  const DonutChart({super.key, required this.segments, required this.title, required this.big, required this.note, this.size = 168});

  final List<DonutSegment> segments;
  final String title;
  final String big;
  final String note;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        SizedBox(
          width: size,
          height: size,
          child: CustomPaint(
            painter: _DonutPainter(segments),
            child: Center(
              child: Padding(
                padding: EdgeInsets.all(size * 0.2),
                // Shrinks only when large phone text makes it taller than the ring.
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: SizedBox(
                    width: size * 0.6,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(title.toUpperCase(), style: AppTextStyles.small.copyWith(color: AppColors.textMuted, letterSpacing: 0.8, fontSize: 10)),
                        FittedBox(
                          child: Text(big, style: AppTextStyles.h2.copyWith(fontWeight: FontWeight.w900)),
                        ),
                        Text(
                          note,
                          textAlign: TextAlign.center,
                          style: AppTextStyles.small.copyWith(color: AppColors.textMuted, fontSize: 10),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: AppSpacing.md,
          runSpacing: AppSpacing.xs,
          children: [
            for (final s in segments)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(color: s.color, shape: BoxShape.circle),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Text(s.label, style: AppTextStyles.small),
                ],
              ),
          ],
        ),
      ],
    );
  }
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.segments);
  final List<DonutSegment> segments;

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = size.width * 0.13;
    final rect = Rect.fromLTWH(stroke / 2, stroke / 2, size.width - stroke, size.height - stroke);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    canvas.drawArc(rect, 0, 2 * pi, false, paint..color = const Color(0xFFE2E8F0));
    final total = segments.fold<double>(0, (s, x) => s + max(0, x.value));
    if (total <= 0) return;
    var start = -pi / 2;
    for (final s in segments) {
      final sweep = max(0, s.value) / total * 2 * pi;
      if (sweep > 0) canvas.drawArc(rect, start, sweep, false, paint..color = s.color);
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_DonutPainter old) => true;
}
