import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_button.dart';

/// Shown after the booking payment: a tick that pops in, confetti falling and a congratulation line.
/// No address or directions here; the partner calls the buyer to fix the visit.
class BookedCelebration extends StatefulWidget {
  const BookedCelebration({super.key, required this.title, required this.onDone});
  final String title;
  final VoidCallback onDone;

  @override
  State<BookedCelebration> createState() => _BookedCelebrationState();
}

class _BookedCelebrationState extends State<BookedCelebration> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 3200))..forward();
  late final List<_Piece> _pieces = _makePieces();

  static List<_Piece> _makePieces() {
    final r = math.Random(7);
    const colors = [AppColors.primary, AppColors.success, Colors.amber, Colors.pinkAccent, Colors.orange, Colors.lightBlue];
    return List.generate(46, (_) => _Piece(
          x: r.nextDouble(),
          delay: r.nextDouble() * 0.35,
          speed: 0.55 + r.nextDouble() * 0.45,
          size: 5 + r.nextDouble() * 6,
          spin: (r.nextDouble() - 0.5) * 12,
          sway: (r.nextDouble() - 0.5) * 0.12,
          color: colors[r.nextInt(colors.length)],
        ));
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tick = CurvedAnimation(parent: _c, curve: const Interval(0, 0.35, curve: Curves.elasticOut));
    final text = CurvedAnimation(parent: _c, curve: const Interval(0.25, 0.6, curve: Curves.easeOut));
    return Stack(
      children: [
        Positioned.fill(
          child: IgnorePointer(child: CustomPaint(painter: _ConfettiPainter(_c, _pieces))),
        ),
        Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: AppSpacing.md),
            ScaleTransition(
              scale: tick,
              child: Container(
                width: 92,
                height: 92,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.success,
                  boxShadow: [BoxShadow(color: AppColors.success.withValues(alpha: 0.4), blurRadius: 24, spreadRadius: 4)],
                ),
                child: const Icon(Icons.check_rounded, color: Colors.white, size: 58),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            FadeTransition(
              opacity: text,
              child: SlideTransition(
                position: Tween<Offset>(begin: const Offset(0, 0.25), end: Offset.zero).animate(text),
                child: Column(
                  children: [
                    Text('Congratulations! 🎉', style: AppTextStyles.h2, textAlign: TextAlign.center),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      '"${widget.title}" is booked for you.',
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    const Text(
                      'Payment received. Your partner has been told and will call you shortly to fix your visit.',
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppButton(label: 'Done', expand: true, onPressed: widget.onDone),
          ],
        ),
      ],
    );
  }
}

class _Piece {
  const _Piece({required this.x, required this.delay, required this.speed, required this.size, required this.spin, required this.sway, required this.color});
  final double x, delay, speed, size, spin, sway;
  final Color color;
}

class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.t, this.pieces) : super(repaint: t);
  final Animation<double> t;
  final List<_Piece> pieces;

  @override
  void paint(Canvas canvas, Size size) {
    for (final p in pieces) {
      final k = ((t.value - p.delay) / p.speed).clamp(0.0, 1.0);
      if (k <= 0 || k >= 1) continue;
      final y = -12 + (size.height + 24) * Curves.easeIn.transform(k);
      final x = size.width * (p.x + p.sway * math.sin(k * 9));
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(p.spin * k);
      final paint = Paint()..color = p.color.withValues(alpha: 1 - k * k);
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: p.size, height: p.size * 0.55), const Radius.circular(1.5)), paint);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => false;
}
