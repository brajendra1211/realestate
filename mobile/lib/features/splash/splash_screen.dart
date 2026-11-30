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

/// How long the splash stays up (the animation itself is shorter; the rest is a calm hold).
const int _totalMs = 2400;
const int _animMs = 1500;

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
        body: Container(
          width: double.infinity,
          height: double.infinity,
          decoration: const BoxDecoration(gradient: AppColors.gradientPrimary),
          child: SafeArea(
            child: AnimatedBuilder(
              animation: _controller,
              builder: (context, _) {
                final logoT = _t(0.0, 0.55, Curves.easeOutBack);
                final fade = _t(0.0, 0.35);
                final nameT = _t(0.35, 0.4);
                final tagT = _t(0.55, 0.4);
                final loaderT = _t(0.5, 0.5);
                return Column(
                  children: [
                    const Spacer(flex: 5),
                    Opacity(
                      opacity: fade,
                      child: Transform.scale(
                        scale: 0.7 + 0.3 * logoT,
                        child: _LogoMark(glow: _t(0.0, 0.8, Curves.easeOut)),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    Opacity(
                      opacity: nameT,
                      child: Transform.translate(
                        offset: Offset(0, (1 - nameT) * 10),
                        child: Text(
                          AppBrand.name,
                          style: AppTextStyles.display.copyWith(color: AppColors.textOnPrimary),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Opacity(
                      opacity: tagT,
                      child: Text(
                        'Built on trust. Found for you.',
                        style: AppTextStyles.caption.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.85)),
                      ),
                    ),
                    const Spacer(flex: 4),
                    Opacity(
                      opacity: loaderT,
                      child: const SizedBox(
                        width: 120,
                        child: ClipRRect(
                          borderRadius: BorderRadius.all(Radius.circular(AppRadius.pill)),
                          child: LinearProgressIndicator(
                            minHeight: 3,
                            color: AppColors.textOnPrimary,
                            backgroundColor: AppColors.glassWhite,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxl),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// The app mark: a white tile with the brand's "p." and a soft neon glow behind it.
class _LogoMark extends StatelessWidget {
  const _LogoMark({required this.glow});
  final double glow;

  @override
  Widget build(BuildContext context) {
    final letter = AppBrand.name.isEmpty ? 'p' : AppBrand.name.substring(0, 1).toLowerCase();
    final style = AppTextStyles.display.copyWith(fontSize: 56, height: 1, fontWeight: FontWeight.w800, color: AppColors.primaryDark);
    return Stack(
      alignment: Alignment.center,
      children: [
        Container(
          width: 190,
          height: 190,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              colors: [
                AppColors.primaryNeon.withValues(alpha: 0.55 * glow),
                AppColors.primaryNeon.withValues(alpha: 0),
              ],
            ),
          ),
        ),
        Container(
          width: 104,
          height: 104,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(AppRadius.xl + 4),
            boxShadow: AppColors.neonGlow,
          ),
          child: Text.rich(
            TextSpan(children: [
              TextSpan(text: letter, style: style),
              TextSpan(text: '.', style: style.copyWith(color: AppColors.primaryNeon)),
            ]),
          ),
        ),
      ],
    );
  }
}
