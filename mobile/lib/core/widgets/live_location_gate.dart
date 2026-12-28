import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';

import '../network/api_client.dart';
import '../network/endpoints.dart';
import '../utils/location_helper.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'app_button.dart';
import 'brand_logo.dart';

/// Live location is mandatory for every signed-in person (buyer, owner, investor, partner).
/// While [signedIn] is true this blocks the whole app until location is on, then keeps sending the
/// current position to the server (on start, every 90 s, and whenever the app comes back to the foreground).
/// Partners are buzzed by this live position instead of the shop address typed at registration.
class LiveLocationGate extends StatefulWidget {
  const LiveLocationGate({super.key, required this.signedIn, this.starting = false, required this.child});

  final bool signedIn;

  /// The logo page is on: location is already being checked, but nothing covers the logo.
  final bool starting;
  final Widget child;

  @override
  State<LiveLocationGate> createState() => _LiveLocationGateState();
}

class _LiveLocationGateState extends State<LiveLocationGate> with WidgetsBindingObserver {
  bool _ok = false;
  bool _checking = false;
  bool _blocked = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (widget.signedIn) _start();
  }

  @override
  void didUpdateWidget(LiveLocationGate old) {
    super.didUpdateWidget(old);
    if (widget.signedIn && !old.signedIn) {
      _start();
    } else if (!widget.signedIn && old.signedIn) {
      _timer?.cancel();
      setState(() { _ok = false; _blocked = false; });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && widget.signedIn) _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  void _start() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 90), (_) => _refresh());
    _refresh();
  }

  Future<void> _refresh({bool openSettings = false}) async {
    if (_checking || !widget.signedIn) return;
    _checking = true;
    if (mounted && !_ok) setState(() {}); // only the blocking screen shows "Checking…"
    Position? pos;
    try {
      pos = openSettings ? await getCurrentLocationOrSettings() : await getCurrentLocation();
    } catch (_) {
      pos = null; // never leave "Checking…" stuck
    }
    _checking = false;
    if (!mounted) return;
    if (pos == null) {
      // A weak GPS fix for a moment must not cover an app that was working: only location that is really switched
      // off or not allowed blocks it.
      if (_ok && await _locationAllowed()) return;
      if (!mounted) return;
      setState(() { _ok = false; _blocked = true; });
      return;
    }
    if (!_ok || _blocked) setState(() { _ok = true; _blocked = false; });
    try {
      await ApiClient.instance.dio.post(Endpoints.liveLocation, data: {'latitude': pos.latitude, 'longitude': pos.longitude});
    } catch (_) {
      // A failed upload is retried on the next tick; the person is not blocked by a network error.
    }
  }

  Future<bool> _locationAllowed() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return false;
      final permission = await Geolocator.checkPermission();
      return permission != LocationPermission.denied && permission != LocationPermission.deniedForever;
    } catch (_) {
      return true;
    }
  }

  @override
  Widget build(BuildContext context) {
    // The app stays the same widget in the same place whether or not the blocking screen is on top. Swapping it
    // between "the child" and "a Stack with the child" would rebuild the whole app (scroll positions and screens
    // reset) every time location came and went.
    final blocking = widget.signedIn && !_ok && !widget.starting;
    return Stack(
      fit: StackFit.expand,
      children: [
        widget.child,
        if (blocking)
          Positioned.fill(
            child: Material(
              color: AppColors.background,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // The gate sits above every screen, so it sets the light status bar icons itself.
                  AnnotatedRegion<SystemUiOverlayStyle>(
                    value: SystemUiOverlayStyle.light,
                    child: ClipRRect(
                      borderRadius: const BorderRadius.vertical(bottom: Radius.circular(AppRadius.xl)),
                      child: BlueprintBackground(
                        child: SafeArea(
                          bottom: false,
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.lg, AppSpacing.lg, AppSpacing.xl),
                            child: Column(
                              children: [
                                const BrandLogo(height: 54, glow: true),
                                const SizedBox(height: AppSpacing.xl),
                                Container(
                                  width: 88,
                                  height: 88,
                                  decoration: BoxDecoration(
                                    color: AppColors.nightRaised,
                                    shape: BoxShape.circle,
                                    border: Border.all(color: AppColors.primaryNeon.withValues(alpha: 0.5), width: 2),
                                  ),
                                  child: const Icon(Icons.location_on, size: 44, color: AppColors.primaryNeon),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text('Turn on your location', style: AppTextStyles.h1, textAlign: TextAlign.center),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            'Pronesto needs your live location to match you with properties and nearby partners. Please allow location access to continue.',
                            textAlign: TextAlign.center,
                            style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
                          ),
                          if (_blocked) ...[
                            const SizedBox(height: AppSpacing.md),
                            Text(
                              'Location is off or blocked. Tap the button, switch location on and allow it for this app.',
                              textAlign: TextAlign.center,
                              style: AppTextStyles.body.copyWith(color: AppColors.error, fontWeight: FontWeight.w600),
                            ),
                          ],
                          const SizedBox(height: AppSpacing.lg),
                          AppButton(
                            label: _blocked ? 'Open location settings' : 'Allow location',
                            loading: _checking,
                            onPressed: () => _refresh(openSettings: _blocked),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
