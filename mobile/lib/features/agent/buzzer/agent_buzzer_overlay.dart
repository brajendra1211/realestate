import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/notifications/push_notifications.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../services/agent_work_service.dart';
import 'buzz_request_sheet.dart';

/// The in-app buzzer: while the partner app is open it checks every 5 seconds for
/// owner listing requests and buyer leads, rings, and slides up a ride-request style card
/// (Rapido / Uber) with the property, distance and a 45-second countdown, so the partner
/// can decide before accepting. The first partner to accept gets the contact; the card
/// vanishes for the rest.
class AgentBuzzerOverlay extends StatefulWidget {
  const AgentBuzzerOverlay({super.key, required this.child});
  final Widget child;

  @override
  State<AgentBuzzerOverlay> createState() => _AgentBuzzerOverlayState();
}

class _AgentBuzzerOverlayState extends State<AgentBuzzerOverlay> with WidgetsBindingObserver {
  late final AgentWorkService _service = AgentWorkService(ApiClient.instance.dio);
  final _player = AudioPlayer();
  Timer? _timer;
  Timer? _tick;
  List<OwnerBuzz> _owners = [];
  List<BuyerBuzz> _buyers = [];
  List<DispatchBuzz> _dispatches = [];
  String? _callPhone; // number of the customer just accepted
  // Pop-ups are real-time: only what was buzzed in the last few minutes, for [kBuzzSeconds] each. A skipped request
  // stays away while its buzzer widens to more partners, until somebody starts the buzzer again.
  final Set<String> _skipped = {};
  final Map<String, DateTime> _shownAt = {};
  String? _busyId;
  String? _text;
  DateTime _textAt = DateTime.now();
  String? get _message => _text;
  set _message(String? text) {
    _text = text;
    _textAt = DateTime.now();
  }

  bool _ringing = false;
  int _missed = 0; // leads that rang while the phone had no internet
  bool _foreground = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _player.setReleaseMode(ReleaseMode.loop).catchError((_) {});
    _poll();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => _poll());
    // Drives the countdown ring; only repaints while a request is actually on screen.
    _tick = Timer.periodic(const Duration(milliseconds: 500), (_) {
      if (!mounted) return;
      if (_owners.isNotEmpty || _buyers.isNotEmpty || _dispatches.isNotEmpty) setState(() {});
      _syncRing();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _poll();
    _syncRing(); // in the background the push notification does the ringing
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _tick?.cancel();
    _player.dispose();
    super.dispose();
  }

  Future<void> _poll() async {
    // Not closed by hand: it goes away by itself the next day.
    if (_message != null && DateTime.now().difference(_textAt) >= const Duration(days: 1)) {
      setState(() {
        _message = null;
        _callPhone = null;
      });
    }
    try {
      final r = await _service.poll();
      if (!mounted) return;
      final owners = r.owners.where((o) => o.fresh && !_skipped.contains(o.round)).toList();
      final buyers = r.buyers.where((b) => b.fresh && !_skipped.contains(b.round)).toList();
      final dispatches = r.dispatches.where((d) => d.fresh && !_skipped.contains(d.key)).toList();
      for (final k in [...owners.map((o) => o.key), ...buyers.map((b) => b.key), ...dispatches.map((d) => d.key)]) {
        _shownAt.putIfAbsent(k, DateTime.now);
      }
      setState(() {
        if (r.missed > 0) _missed = r.missed;
        _owners = owners;
        _buyers = buyers;
        _dispatches = dispatches;
      });
      _syncRing();
    } catch (_) {
      // offline or signed out: try again on the next tick
    }
  }

  /// The ring plays for as long as a request card is on screen, and stops on accept, skip or time out.
  Future<void> _syncRing() async {
    final want = _foreground && (_owners.any((o) => _visible(o.key)) || _buyers.any((b) => _visible(b.key)) || _dispatches.any((d) => _visible(d.key)));
    if (want == _ringing) return;
    _ringing = want;
    try {
      if (want) {
        await _player.play(AssetSource('sounds/ring_alert.wav'));
      } else {
        await _player.stop();
      }
    } catch (_) {
      _ringing = false; // try again on the next tick
    }
  }

  void _skip(String id, String round) {
    PushNotifications.stopRinging(id);
    setState(() {
      _skipped.add(round);
      _owners = _owners.where((o) => o.round != round).toList();
      _buyers = _buyers.where((b) => b.round != round).toList();
      _dispatches = _dispatches.where((d) => d.key != round).toList();
    });
    _syncRing();
  }

  Future<void> _acceptOwner(OwnerBuzz o) async {
    PushNotifications.stopRinging(o.id);
    setState(() {
      _busyId = o.id;
      _message = null;
    });
    try {
      await _service.acceptOwner(o.id);
      if (!mounted) return;
      setState(() { _owners = _owners.where((x) => x.id != o.id).toList(); });
      context.go(RoutePaths.agentOwnerRequests);
    } catch (e) {
      if (mounted) {
        setState(() {
          _message = workError(e);
          _owners = _owners.where((x) => x.id != o.id).toList();
        });
      }
    } finally {
      if (mounted) setState(() { _busyId = null; });
    }
  }

  Future<void> _acceptBuyer(BuyerBuzz b) async {
    PushNotifications.stopRinging(b.id);
    setState(() {
      _busyId = b.id;
      _message = null;
    });
    try {
      await _service.acceptBuyer(b.id);
      if (!mounted) return;
      setState(() { _buyers = _buyers.where((x) => x.id != b.id).toList(); });
      context.go(RoutePaths.agentBuyerLeads);
    } catch (e) {
      if (mounted) {
        setState(() {
          _message = workError(e);
          _buyers = _buyers.where((x) => x.id != b.id).toList();
        });
      }
    } finally {
      if (mounted) setState(() { _busyId = null; });
    }
  }

  Future<void> _acceptDispatch(DispatchBuzz d) async {
    PushNotifications.stopRinging(d.id);
    setState(() {
      _busyId = d.id;
      _message = null;
      _callPhone = null;
    });
    try {
      final buyer = await _service.acceptDispatch(d.id);
      if (!mounted) return;
      setState(() {
        _dispatches = _dispatches.where((x) => x.id != d.id).toList();
        _message = 'Accepted. ${buyer.name}${buyer.phone != null ? ' · ${buyer.phone}' : ''}';
        _callPhone = buyer.phone;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          // The server answers with a code when someone else was quicker.
          final text = workError(e);
          _message = text.contains('alreadyMatched') ? 'Another partner has already accepted this customer.' : text;
          _dispatches = _dispatches.where((x) => x.id != d.id).toList();
        });
      }
    } finally {
      if (mounted) setState(() { _busyId = null; });
    }
  }

  int _secondsLeft(String key) {
    final at = _shownAt[key];
    if (at == null) return kBuzzSeconds;
    final left = kBuzzSeconds - DateTime.now().difference(at).inSeconds;
    return left.clamp(0, kBuzzSeconds);
  }

  bool _visible(String key) => _secondsLeft(key) > 0;

  @override
  Widget build(BuildContext context) {
    final owners = _owners.where((o) => _visible(o.key)).toList();
    final buyers = _buyers.where((b) => _visible(b.key)).toList();
    final dispatches = _dispatches.where((d) => _visible(d.key)).toList();
    final total = owners.length + buyers.length + dispatches.length;
    Widget? sheet;
    if (dispatches.isNotEmpty) {
      sheet = _dispatchSheet(dispatches.first, total - 1);
    } else if (buyers.isNotEmpty) {
      sheet = _buyerSheet(buyers.first, total - 1);
    } else if (owners.isNotEmpty) {
      sheet = _ownerSheet(owners.first, total - 1);
    }
    return Stack(
      children: [
        widget.child,
        if (sheet != null)
          Positioned.fill(
            child: Material(
              color: AppColors.textSecondary,
              child: Align(
                alignment: Alignment.bottomCenter,
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.9),
                  child: sheet,
                ),
              ),
            ),
          ),
        if (_missed > 0 && sheet == null)
          Positioned.fill(
            child: Material(
              color: AppColors.textSecondary,
              child: Center(
                child: Container(
                  margin: const EdgeInsets.all(AppSpacing.xl),
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(AppRadius.md)),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.notifications_active, size: 40, color: AppColors.primary),
                      const SizedBox(height: AppSpacing.md),
                      Text('Your internet was off', style: Theme.of(context).textTheme.titleMedium, textAlign: TextAlign.center),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        _missed == 1 ? '1 new lead came in while you were offline.' : '$_missed new leads came in while you were offline.',
                        style: Theme.of(context).textTheme.bodyMedium,
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      SizedBox(width: double.infinity, child: ElevatedButton(onPressed: () => setState(() { _missed = 0; }), child: const Text('OK'))),
                    ],
                  ),
                ),
              ),
            ),
          ),
        if (_message != null)
          Positioned(
            left: 12,
            right: 12,
            top: MediaQuery.of(context).padding.top + 8,
            child: Material(
              color: Colors.transparent,
              child: Container(
                padding: const EdgeInsets.all(AppSpacing.md),
                decoration: BoxDecoration(color: AppColors.textPrimary, borderRadius: BorderRadius.circular(AppRadius.md)),
                child: Row(
                  children: [
                    Expanded(child: Text(_message!, style: const TextStyle(color: AppColors.surface, fontWeight: FontWeight.w600))),
                    if (_callPhone != null)
                      TextButton(
                        onPressed: () => launchUrl(Uri(scheme: 'tel', path: _callPhone)),
                        child: const Text('Call', style: TextStyle(color: AppColors.surface, fontWeight: FontWeight.w800)),
                      ),
                    InkWell(
                      onTap: () => setState(() {
                        _message = null;
                        _callPhone = null;
                      }),
                      child: const Icon(Icons.close, color: AppColors.surface, size: 20),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _ownerSheet(OwnerBuzz o, int more) {
    final p = o.property;
    final place = [o.locality, o.city].where((e) => e != null && e.isNotEmpty).join(', ');
    final rows = <BuzzRow>[
      BuzzRow(Icons.place, place.isEmpty ? o.city : place + (o.distanceKm != null ? ' · ${o.distanceKm} km from you' : ''), bold: true),
      if (p != null)
        BuzzRow(
          Icons.apartment_rounded,
          '${(p['type'] as String).replaceAll('_', ' ')}'
          '${p['bedrooms'] != null ? ' · ${p['bedrooms']} BHK' : ''}'
          '${p['areaSqft'] != null ? ' · ${p['areaSqft']} sqft' : ''}',
        ),
      if (p != null) BuzzRow(Icons.add_a_photo_outlined, '${p['photos']} photos added'),
      if (o.propertyType != null) BuzzRow(Icons.apartment_rounded, '${o.sell ? 'Sell' : 'Rent out'} · ${o.propertyType!.replaceAll('_', ' ').toLowerCase()}', bold: true),
      if (o.ask.isNotEmpty) BuzzRow(Icons.place, o.ask, bold: true),
      BuzzRow(Icons.verified, 'Owner number verified by OTP · you earn ₹${o.agentSplit} when the owner pays'),
    ];
    return BuzzRequestSheet(
      accent: AppColors.primary,
      badge: o.sell ? 'OWNER WANTS TO SELL' : 'OWNER WANTS TO RENT OUT',
      bigValue: p != null && p['rent'] != null ? '₹${p['rent']}' : null,
      bigLabel: p != null && p['rent'] != null ? 'rent / month' : null,
      title: p != null ? '${p['title']}' : 'Owner wants to list a property',
      subtitle: p == null ? 'You visit and add all the details after you accept' : null,
      imageUrl: p != null && p['photo'] != null ? _abs(p['photo'] as String) : null,
      rows: rows,
      extra: o.mapUrl == null
          ? null
          : Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () => launchUrl(Uri.parse(o.mapUrl!), mode: LaunchMode.externalApplication),
                icon: const Icon(Icons.map_outlined, size: 20),
                label: const Text('View on map'),
              ),
            ),
      footnote: 'Accept, visit the property, add all the details and photos yourself, then verify with the owner\'s OTP. ${o.sell ? 'After the owner pays, the admin team lists it.' : 'The listing goes live when the owner pays.'}',
      secondsLeft: _secondsLeft(o.key),
      acceptLabel: 'Accept request',
      busy: _busyId == o.id,
      moreWaiting: more,
      onAccept: () => _acceptOwner(o),
      onSkip: () => _skip(o.id, o.round),
    );
  }

  Widget _dispatchSheet(DispatchBuzz d, int more) {
    final away = d.distanceKm != null ? '${d.distanceKm} km from you' : '';
    return BuzzRequestSheet(
      accent: AppColors.success,
      badge: 'CUSTOMER NEAR YOU',
      title: 'Wants a ${d.summary}',
      rows: [
        BuzzRow(Icons.place, [d.where, away].where((e) => e.isNotEmpty).join(' · '), bold: true),
        if (d.budget.isNotEmpty) BuzzRow(Icons.apartment_rounded, 'Budget: ${d.budget}'),
        if (d.agentSplit > 0) BuzzRow(Icons.verified, 'You earn ₹${d.agentSplit} when you accept'),
      ],
      footnote: 'The first partner to accept gets the customer\'s number.',
      secondsLeft: _secondsLeft(d.key),
      acceptLabel: 'Accept lead',
      busy: _busyId == d.id,
      moreWaiting: more,
      onAccept: () => _acceptDispatch(d),
      onSkip: () => _skip(d.id, d.key),
    );
  }

  Widget _buyerSheet(BuyerBuzz b, int more) {
    return BuzzRequestSheet(
      accent: AppColors.success,
      badge: b.fromOwner
          ? (b.primary ? 'OWNER IS RINGING YOUR LISTING' : 'OWNER NEEDS A PARTNER')
          : (b.primary ? 'BUYER IS RINGING YOUR LISTING' : 'BUYER NEAR YOU'),
      bigValue: b.price != null ? '₹${b.price}' : null,
      title: b.title.isNotEmpty ? b.title : b.summary,
      subtitle: b.kind.isNotEmpty ? b.kind : null,
      rows: [
        if (b.changing) const BuzzRow(Icons.info_outline, 'This buyer is changing their channel partner', bold: true),
        if (b.where.isNotEmpty) BuzzRow(Icons.place, b.where + (b.distanceKm != null ? ' · ${b.distanceKm} km from you' : ''), bold: true),
        if (b.listedByLabel.isNotEmpty) BuzzRow(Icons.badge_outlined, b.listedByLabel),
        if (b.stage.isNotEmpty) BuzzRow(Icons.radar, 'Buzz stage: ${b.stage}'),
      ],
      footnote: b.primary
          ? 'Accept to get the ${b.fromOwner ? 'owner' : 'buyer'}\'s number and call them.'
          : 'Accept to get the ${b.fromOwner ? 'owner' : 'buyer'}\'s number. You will be attached to this property.',
      secondsLeft: _secondsLeft(b.key),
      acceptLabel: 'Accept lead',
      busy: _busyId == b.id,
      moreWaiting: more,
      onAccept: () => _acceptBuyer(b),
      onSkip: () => _skip(b.id, b.round),
    );
  }

  String _abs(String url) => url.startsWith('http') ? url : '${ApiClient.baseUrl}$url';
}
