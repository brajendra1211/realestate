import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/notifications/push_notifications.dart';
import '../../core/router/route_paths.dart';
import '../../core/startup.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/widgets/brand_logo.dart';
import '../../providers/agent_auth_provider.dart';
import '../../providers/customer_auth_provider.dart';

/// The logo draws itself, a light sweeps over it, and it holds until [_hold]; the rest is the way out.
const int _animMs = 2600;
const double _hold = 0.9;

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
    // preserve: with animations switched off the finished logo still stays for the same time.
    _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: _animMs), animationBehavior: AnimationBehavior.preserve);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    final agentAuth = context.read<AgentAuthProvider>();
    final customerAuth = context.read<CustomerAuthProvider>();
    final logoShown = _showLogo();
    await appStartup;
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

    await Future.wait<void>([sessionsRestored, logoShown]);
    if (!mounted) return;
    await _controller.forward();
    if (!mounted) return;
    context.go(RoutePaths.home);
  }

  Future<void> _showLogo() async {
    // Until the first frame is really on the screen the phone's own (plain) start page covers this one,
    // and the drawing would play unseen behind it.
    await Future.any([WidgetsBinding.instance.waitUntilFirstFrameRasterized, Future.delayed(const Duration(seconds: 1))]);
    if (mounted) await _controller.animateTo(_hold);
  }

  /// How far the part between [from] and [to] of the whole animation is, eased.
  double _part(double t, double from, double to, [Curve curve = Curves.easeOutCubic]) => curve.transform(((t - from) / (to - from)).clamp(0.0, 1.0));

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: Colors.transparent,
        systemNavigationBarContrastEnforced: false,
      ),
      child: Scaffold(
        backgroundColor: AppColors.night,
        body: AnimatedBuilder(
          animation: _controller,
          builder: (context, _) {
            final t = MediaQuery.disableAnimationsOf(context) ? _hold : _controller.value;
            final width = (MediaQuery.sizeOf(context).width * 0.74).clamp(200.0, 420.0);
            final tagline = _part(t, 0.48, 0.68);
            final out = _part(t, _hold, 1, Curves.easeIn);
            return Opacity(
              opacity: 1 - out,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  // A soft neon light that opens up behind the logo.
                  Transform.scale(
                    scale: 0.5 + 0.5 * _part(t, 0, 0.6),
                    child: OverflowBox(
                      maxWidth: width * 1.9,
                      maxHeight: width * 1.9,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: RadialGradient(
                            colors: [AppColors.primaryNeon.withValues(alpha: 0.2 * _part(t, 0, 0.6)), AppColors.primaryNeon.withValues(alpha: 0)],
                          ),
                        ),
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ),
                  Transform.scale(
                    scale: 0.92 + 0.08 * _part(t, 0, 0.6) + 0.12 * out,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        // 3.64 is the logo's width for a height of 1.
                        BrandLogo(height: width / 3.64, progress: (t / 0.55).clamp(0.0, 1.0), shine: _part(t, 0.55, 0.85, Curves.easeInOut), glow: true),
                        const SizedBox(height: AppSpacing.lg),
                        Opacity(
                          opacity: tagline,
                          child: Transform.translate(
                            offset: Offset(0, 14 * (1 - tagline)),
                            child: Text('Built on trust. Found for you.', style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted)),
                          ),
                        ),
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
