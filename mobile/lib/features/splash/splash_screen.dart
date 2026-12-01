import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/config/app_brand.dart';
import '../../core/notifications/push_notifications.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../providers/agent_auth_provider.dart';
import '../../providers/customer_auth_provider.dart';

/// How long the splash stays up (the animation itself is a little shorter; the rest is a calm hold).
const int _totalMs = 3800;
const int _animMs = 3400;

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: _animMs))..forward();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final agentAuth = context.read<AgentAuthProvider>();
    final customerAuth = context.read<CustomerAuthProvider>();
    final sessionsRestored = Future.wait([
      agentAuth.restoreSession(),
      customerAuth.restoreSession(),
    ]);

    // A cold launch via the incoming-ring notification shouldn't sit behind
    // the splash animation — a real call doesn't wait for an app's splash screen.
    final ringPayload = await PushNotifications.takeLaunchRingPayload();
    if (ringPayload != null) {
      await sessionsRestored;
      if (!mounted) return;
      context.go(incomingRingLocation(ringPayload));
      return;
    }

    await Future.wait([
      sessionsRestored,
      Future.delayed(const Duration(milliseconds: _totalMs)),
    ]);
    if (!mounted) return;
    context.go(RoutePaths.home);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Progress (0..1) of a sub-animation that starts at [start] and lasts [dur] (both 0..1 of the whole).
  double _t(double start, double dur, [Curve curve = Curves.easeOutCubic]) {
    final raw = ((_controller.value - start) / dur).clamp(0.0, 1.0);
    return curve.transform(raw);
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      // Light status-bar icons on the blue gradient.
      value: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        body: AnimatedBuilder(
          animation: _controller,
          builder: (context, _) {
            final v = _controller.value;
            final logoT = _t(0.50, 0.25, Curves.easeOutBack);
            final logoFade = _t(0.50, 0.15);
            final nameT = _t(0.64, 0.2);
            final tagT = _t(0.74, 0.2);
            final loaderT = _t(0.5, 0.4);
            // Slow camera pull-back over the whole animation gives the scene depth.
            final zoom = 1.12 - 0.12 * Curves.easeOutCubic.transform(v);
            return Container(
              width: double.infinity,
              height: double.infinity,
              decoration: const BoxDecoration(gradient: AppColors.gradientSplash),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  // Skyline of glass towers rising from the ground.
                  Positioned(
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: MediaQuery.sizeOf(context).height * 0.62,
                    child: Transform.scale(
                      scale: zoom,
                      alignment: Alignment.bottomCenter,
                      child: CustomPaint(painter: _CityPainter(v)),
                    ),
                  ),
                  SafeArea(
                    child: Column(
                      children: [
                        const Spacer(flex: 2),
                        Opacity(
                          opacity: logoFade,
                          child: Transform.translate(
                            offset: Offset(0, (1 - logoT) * -40),
                            child: Transform.scale(scale: 0.6 + 0.4 * logoT, child: const _LogoMark()),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Opacity(
                          opacity: nameT,
                          child: Transform.translate(
                            offset: Offset(0, (1 - nameT) * 10),
                            child: Text(AppBrand.name, style: AppTextStyles.display.copyWith(color: AppColors.textOnPrimary)),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Opacity(
                          opacity: tagT,
                          child: Text(
                            'Built on trust. Found for you.',
                            style: AppTextStyles.caption.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.9)),
                          ),
                        ),
                        const Spacer(flex: 5),
                        Opacity(
                          opacity: loaderT,
                          child: const SizedBox(
                            width: 120,
                            child: ClipRRect(
                              borderRadius: BorderRadius.all(Radius.circular(AppRadius.pill)),
                              child: LinearProgressIndicator(minHeight: 3, color: AppColors.textOnPrimary, backgroundColor: AppColors.glassWhite),
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xxl),
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

/// The app mark: a white tile with the brand's "p.".
class _LogoMark extends StatelessWidget {
  const _LogoMark();

  @override
  Widget build(BuildContext context) {
    final letter = AppBrand.name.isEmpty ? 'p' : AppBrand.name.substring(0, 1).toLowerCase();
    final style = AppTextStyles.display.copyWith(fontSize: 52, height: 1, fontWeight: FontWeight.w800, color: AppColors.primary);
    return Container(
      width: 96,
      height: 96,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl + 4),
        boxShadow: const [BoxShadow(color: AppColors.scrimDark, blurRadius: 28, offset: Offset(0, 12))],
      ),
      child: Text.rich(
        TextSpan(children: [
          TextSpan(text: letter, style: style),
          TextSpan(text: '.', style: style.copyWith(color: AppColors.primaryNeon)),
        ]),
      ),
    );
  }
}

/// Draws an isometric city of translucent glass towers that grow out of a glowing ground grid, then
/// light up their windows one by one. Everything is drawn in code, so the animation ships in a patch.
class _CityPainter extends CustomPainter {
  _CityPainter(this.t);

  /// 0..1 progress of the whole splash animation.
  final double t;

  // gridX, gridY, width, depth, height (all in grid units), start delay (0..1 of the animation)
  static const _towers = <List<double>>[
    [-0.5, -1.6, 1.2, 1.2, 6.8, 0.00],
    [-2.1, -0.1, 1.4, 1.4, 4.2, 0.07],
    [1.5, -1.1, 1.3, 1.3, 5.4, 0.04],
    [-0.1, 0.2, 1.6, 1.6, 3.2, 0.14],
    [3.2, 0.1, 1.0, 1.0, 3.8, 0.11],
    [1.8, 1.1, 1.2, 1.2, 2.5, 0.20],
    [-2.0, 1.9, 1.1, 1.1, 2.1, 0.23],
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final u = size.width / 11.5;
    canvas.save();
    canvas.translate(size.width / 2, size.height * 0.80);

    Offset iso(double x, double y, double z) => Offset((x - y) * 0.866 * u, (x + y) * 0.5 * u - z * u);

    // Ground glow and lattice.
    final groundT = Curves.easeOut.transform((t / 0.25).clamp(0.0, 1.0));
    final glowRect = Rect.fromCenter(center: Offset.zero, width: size.width * 1.1, height: u * 4.6);
    canvas.drawOval(
      glowRect,
      Paint()
        ..shader = RadialGradient(colors: [
          AppColors.surface.withValues(alpha: 0.28 * groundT),
          AppColors.surface.withValues(alpha: 0),
        ]).createShader(glowRect),
    );
    final grid = Paint()
      ..color = AppColors.surface.withValues(alpha: 0.16 * groundT)
      ..strokeWidth = 1;
    for (var i = -6; i <= 6; i++) {
      canvas.drawLine(iso(i.toDouble(), -6, 0), iso(i.toDouble(), 6, 0), grid);
      canvas.drawLine(iso(-6, i.toDouble(), 0), iso(6, i.toDouble(), 0), grid);
    }

    // Back to front: towers further from the viewer (smaller x + y) are drawn first.
    final order = [..._towers]..sort((a, b) => (a[0] + a[1]).compareTo(b[0] + b[1]));
    for (var n = 0; n < order.length; n++) {
      final tw = order[n];
      final grow = Curves.easeOutBack.transform(((t - 0.06 - tw[5]) / 0.42).clamp(0.0, 1.0));
      if (grow <= 0) continue;
      _tower(canvas, iso, tw[0], tw[1], tw[2], tw[3], tw[4] * grow, n);
    }
    canvas.restore();
  }

  void _quad(Canvas canvas, Paint paint, List<Offset> p) {
    canvas.drawPath(Path()..addPolygon(p, true), paint);
  }

  void _tower(Canvas canvas, Offset Function(double, double, double) iso, double x, double y, double w, double d, double h, int seed) {
    final top = [iso(x, y, h), iso(x + w, y, h), iso(x + w, y + d, h), iso(x, y + d, h)];
    final leftFace = [iso(x, y + d, 0), iso(x + w, y + d, 0), iso(x + w, y + d, h), iso(x, y + d, h)]; // the y + d side
    final rightFace = [iso(x + w, y, 0), iso(x + w, y + d, 0), iso(x + w, y + d, h), iso(x + w, y, h)]; // the x + w side

    _quad(canvas, Paint()..color = AppColors.surface.withValues(alpha: 0.30), leftFace);
    _quad(canvas, Paint()..color = AppColors.primaryDark.withValues(alpha: 0.55), rightFace);
    _quad(canvas, Paint()..color = AppColors.surface.withValues(alpha: 0.62), top);

    final edge = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = AppColors.surface.withValues(alpha: 0.55);
    for (final f in [leftFace, rightFace, top]) {
      canvas.drawPath(Path()..addPolygon(f, true), edge);
    }

    // Windows: a lit grid on each face; they switch on after the towers have risen.
    final rows = (h * 1.3).floor();
    final colsL = (w * 2).floor();
    final colsR = (d * 2).floor();
    final lit = ((t - 0.35) / 0.5).clamp(0.0, 1.0);
    for (var r = 0; r < rows; r++) {
      final z0 = 0.35 + r * 0.77;
      for (var c = 0; c < colsL; c++) {
        final xa = x + 0.12 + c * (w / colsL);
        _window(canvas, iso, xa, y + d, xa + (w / colsL) * 0.55, y + d, z0, z0 + 0.42, seed * 31 + r * 7 + c, lit, true);
      }
      for (var c = 0; c < colsR; c++) {
        final ya = y + 0.12 + c * (d / colsR);
        _window(canvas, iso, x + w, ya, x + w, ya + (d / colsR) * 0.55, z0, z0 + 0.42, seed * 17 + r * 5 + c + 3, lit, false);
      }
    }
  }

  void _window(Canvas canvas, Offset Function(double, double, double) iso, double x1, double y1, double x2, double y2, double z1, double z2, int seed, double lit, bool bright) {
    final phase = ((seed * 2654435761) % 1000) / 1000.0;
    // Each window turns on at its own moment, then flickers gently.
    final on = (lit * 1.4 - phase).clamp(0.0, 1.0);
    if (on <= 0) return;
    final flicker = 0.8 + 0.2 * math.sin(t * 24 + seed);
    final a = (bright ? 0.92 : 0.7) * on * flicker;
    _quad(
      canvas,
      Paint()..color = AppColors.surface.withValues(alpha: a.clamp(0.0, 1.0)),
      [iso(x1, y1, z1), iso(x2, y2, z1), iso(x2, y2, z2), iso(x1, y1, z2)],
    );
  }

  @override
  bool shouldRepaint(covariant _CityPainter oldDelegate) => oldDelegate.t != t;
}
