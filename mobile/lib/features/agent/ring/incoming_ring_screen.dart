import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/notifications/push_notifications.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/widgets/brand_logo.dart';
import '../buzzer/buzz_request_sheet.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_spacing.dart';

/// Shown full-screen (even over the lock screen, via MainActivity's window
/// flags + the triggering notification's fullScreenIntent) when a buyer
/// rings a channel partner's listing. It looks like a ride request (Rapido /
/// Uber): the buyer and property details with a 45-second countdown and
/// Accept / Decline, not a phone-call screen. Unanswered it auto-declines
/// after [kBuzzSeconds] so a missed request doesn't leave the screen stuck.
class IncomingRingScreen extends StatefulWidget {
  const IncomingRingScreen({
    super.key,
    required this.propertyTitle,
    required this.buyerName,
    required this.buyerPhone,
    this.propertyWhere = '',
    this.propertyPrice = '',
    this.propertyKind = '',
    this.listedBy = '',
    this.propertyId = '',
    this.silent = false,
  });

  final String propertyId;
  /// Opened from a soundless notification (buzzer alerts are off).
  final bool silent;

  final String propertyTitle;
  final String buyerName;
  final String buyerPhone;
  final String propertyWhere;
  final String propertyPrice;
  final String propertyKind;
  final String listedBy;

  @override
  State<IncomingRingScreen> createState() => _IncomingRingScreenState();
}

class _IncomingRingScreenState extends State<IncomingRingScreen> {
  final _player = AudioPlayer();
  final _startedAt = DateTime.now();
  Timer? _autoDismissTimer;
  Timer? _tick;
  bool _resolved = false;

  int get _secondsLeft => (kBuzzSeconds - DateTime.now().difference(_startedAt).inSeconds).clamp(0, kBuzzSeconds);

  @override
  void initState() {
    super.initState();
    if (!widget.silent) _startRinging();
    _autoDismissTimer = Timer(const Duration(seconds: kBuzzSeconds), _decline);
    _tick = Timer.periodic(const Duration(milliseconds: 500), (_) {
      if (mounted) setState(() {});
    });
  }

  Future<void> _startRinging() async {
    try {
      await _player.setReleaseMode(ReleaseMode.loop);
      await _player.play(AssetSource('sounds/ring_alert.wav'));
    } catch (_) {
      // The partner still sees the full-screen Accept/Decline card even if
      // playback fails (e.g. silenced media session): the takeover itself is
      // the main signal, sound is the enhancement.
    }
  }

  Future<void> _stopRinging() async {
    PushNotifications.stopRinging(widget.propertyId);
    try {
      await _player.stop();
    } catch (_) {
      // Already stopped/disposed: fine to ignore.
    }
  }

  void _decline() {
    if (_resolved) return;
    _resolved = true;
    _autoDismissTimer?.cancel();
    _tick?.cancel();
    _stopRinging();
    if (mounted) {
      if (context.canPop()) {
        context.pop();
      } else {
        context.go(RoutePaths.agentDashboard);
      }
    }
  }

  Future<void> _accept() async {
    if (_resolved) return;
    _resolved = true;
    _autoDismissTimer?.cancel();
    _tick?.cancel();
    await _stopRinging();
    if (!mounted) return;

    // Accepting opens the dialer on the buyer's number, then lands on the dashboard.
    if (widget.buyerPhone.isNotEmpty) {
      try {
        await launchUrl(Uri(scheme: 'tel', path: widget.buyerPhone));
      } catch (_) {
        // No dialer available: still take them to the dashboard rather than leaving them stuck.
      }
    }
    if (mounted) context.go(RoutePaths.agentDashboard);
  }

  @override
  void dispose() {
    _autoDismissTimer?.cancel();
    _tick?.cancel();
    _player.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final who = widget.buyerName.isNotEmpty ? widget.buyerName : 'A buyer';
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _decline();
      },
      child: Scaffold(
        backgroundColor: AppColors.night,
        body: BlueprintBackground(child: Column(
          children: [
            Expanded(
              child: SafeArea(
                bottom: false,
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const BrandLogo(height: 44, glow: true),
                      const SizedBox(height: AppSpacing.xl),
                      const _RingingBell(),
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        'New buyer request',
                        style: AppTextStyles.h1.copyWith(color: AppColors.onNight),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            BuzzRequestSheet(
              accent: AppColors.success,
              badge: 'BUYER WANTS TO TALK',
              bigValue: widget.propertyPrice.isNotEmpty ? '₹${widget.propertyPrice}' : null,
              title: who,
              subtitle: widget.propertyTitle.isNotEmpty ? 'is interested in "${widget.propertyTitle}"' : 'wants to talk to you',
              rows: [
                if (widget.propertyKind.isNotEmpty) BuzzRow(Icons.apartment_rounded, widget.propertyKind),
                if (widget.propertyWhere.isNotEmpty) BuzzRow(Icons.place, widget.propertyWhere, bold: true),
                if (widget.listedBy.isNotEmpty) BuzzRow(Icons.badge_outlined, widget.listedBy),
              ],
              footnote: 'Accept to call the buyer now.',
              secondsLeft: _secondsLeft,
              acceptLabel: 'Accept & call buyer',
              skipLabel: 'Decline',
              onAccept: _accept,
              onSkip: _decline,
            ),
          ],
        )),
      ),
    );
  }
}

/// The bell with waves running out of it, for as long as the phone rings.
class _RingingBell extends StatefulWidget {
  const _RingingBell();

  @override
  State<_RingingBell> createState() => _RingingBellState();
}

class _RingingBellState extends State<_RingingBell> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: 150,
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, child) => Stack(
            alignment: Alignment.center,
            children: [
              for (final t in [_c.value, (_c.value + 0.5) % 1])
                Container(
                  width: 84 + 66 * t,
                  height: 84 + 66 * t,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.primaryNeon.withValues(alpha: 0.7 * (1 - t)), width: 2),
                  ),
                ),
              child!,
            ],
          ),
          child: Container(
            width: 84,
            height: 84,
            decoration: const BoxDecoration(shape: BoxShape.circle, gradient: AppColors.gradientPrimary),
            child: const Icon(Icons.notifications_active_rounded, color: AppColors.onNight, size: 42),
          ),
        ),
      );
}
