import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'route_paths.dart';
import 'tab_roots.dart';

/// Back works like "previous window" on a laptop: it returns to the screen you were on before.
///
/// Most screens are opened with `context.go`, which replaces the whole stack, so the plain back
/// button used to have nothing to pop. This keeps its own history of visited screens. Order of handling:
///   1. Anything that can be popped (dialog, bottom sheet, pushed screen) is popped first.
///   2. A bottom tab goes to its panel's first tab, then to the public Home (never straight out of the app).
///   3. Any other screen goes back to the previous screen in the history (sign-in / splash steps are skipped).
///   4. With no history left, fall back to the screen "above" this one (see [parentOf]).
///   5. On the home screen, back asks to press again within 2 seconds before leaving the app.
class AppBackDispatcher extends RootBackButtonDispatcher {
  AppBackDispatcher(this.router, this.messengerKey) {
    instance = this;
    _current = _location();
    router.routerDelegate.addListener(_onRouteChanged);
  }

  /// The one dispatcher of the running app, so in-screen back arrows share the same history.
  static AppBackDispatcher? instance;

  /// Profile is a tab of both bars; this says whose bar is on screen.
  bool Function() partnerSignedIn = () => false;

  final GoRouter router;
  final GlobalKey<ScaffoldMessengerState> messengerKey;
  final List<String> _history = [];
  String _current = '';
  DateTime? _ignoreUntil;
  DateTime? _lastBack;

  static const _maxHistory = 40;

  String _location() => router.routerDelegate.currentConfiguration.uri.toString();

  static bool _isTransient(String location) {
    final path = Uri.parse(location).path;
    return path == RoutePaths.splash ||
        path.endsWith('/login') ||
        path.endsWith('/verify') ||
        path.endsWith('/register') ||
        path.endsWith('/forgot-password') ||
        path == RoutePaths.incomingRing;
  }

  void _onRouteChanged() {
    final loc = _location();
    if (loc == _current) return;
    final ignoring = _ignoreUntil != null && DateTime.now().isBefore(_ignoreUntil!);
    if (!ignoring && _current.isNotEmpty && !_isTransient(_current) && (_history.isEmpty || _history.last != _current)) {
      _history.add(_current);
      if (_history.length > _maxHistory) _history.removeAt(0);
    }
    _current = loc;
  }

  void _markGoingBack() => _ignoreUntil = DateTime.now().add(const Duration(milliseconds: 600));

  /// Steps back once. Returns false when there is nothing left to go back to (the caller may exit the app).
  bool goBackOnce() {
    // A bottom tab: back goes to the first tab of its bar, from there out of the panel to the public Home,
    // and only from Home does it offer to leave the app. (Other screens use the history below.)
    final path = Uri.parse(_current).path;
    final tabs = PanelTabs.groupOf(path, partner: partnerSignedIn());
    if (tabs != null) {
      final first = tabs.first.path;
      final target = path != first ? first : (path != RoutePaths.home ? RoutePaths.home : null);
      if (target == null) return false;
      _history.clear();
      _markGoingBack();
      router.go(target);
      _current = target;
      return true;
    }

    // Drop the entries that point at where we already are.
    while (_history.isNotEmpty && (_history.last == _current || _isTransient(_history.last))) {
      _history.removeLast();
    }
    if (_history.isNotEmpty) {
      final target = _history.removeLast();
      _markGoingBack();
      router.go(target);
      _current = target;
      return true;
    }
    final parent = parentOf(Uri.parse(_current).path);
    if (parent != null) {
      _markGoingBack();
      router.go(parent);
      _current = parent;
      return true;
    }
    return false;
  }

  /// Back arrow inside a screen: same behaviour as the phone's back button (minus the exit prompt).
  void goBackFromArrow(BuildContext context) {
    final nav = Navigator.of(context);
    if (nav.canPop()) {
      _markGoingBack();
      nav.pop();
      return;
    }
    goBackOnce();
  }

  @override
  Future<bool> didPopRoute() async {
    _markGoingBack();
    if (await super.didPopRoute()) return true;
    _ignoreUntil = null;

    if (goBackOnce()) return true;

    final now = DateTime.now();
    final last = _lastBack;
    if (last != null && now.difference(last) < const Duration(seconds: 2)) return false; // leave the app
    _lastBack = now;
    messengerKey.currentState
      ?..clearSnackBars()
      ..showSnackBar(const SnackBar(content: Text('Press back again to exit'), duration: Duration(seconds: 2)));
    return true;
  }

  /// The screen to show when back is pressed on [path] with no history; null means "this is the top: exit".
  static String? parentOf(String path) {
    if (path == RoutePaths.home || path == RoutePaths.splash || path.isEmpty) return null;

    // Sign-in sub-steps go back to their sign-in screen.
    if (path == RoutePaths.buyerVerify) return RoutePaths.buyerLogin;
    if (path == RoutePaths.investorVerify) return RoutePaths.investorLogin;
    if (path == RoutePaths.agentVerify ||
        path == RoutePaths.agentRegister ||
        path == RoutePaths.agentForgotPassword) {
      return RoutePaths.agentLogin;
    }
    if (path == RoutePaths.buyerLogin ||
        path == RoutePaths.investorLogin ||
        path == RoutePaths.agentLogin ||
        path == RoutePaths.ownerLogin ||
        path == RoutePaths.ownerStart ||
        path == RoutePaths.ownerStatus) {
      return RoutePaths.home;
    }
    if (path.startsWith('/owner/details/')) return RoutePaths.ownerStatus;

    // Inside a panel: sub-screens go to that panel's dashboard, the dashboard goes home.
    if (path == RoutePaths.agentDashboard) return RoutePaths.home;
    if (path.startsWith('/agent/')) return RoutePaths.agentDashboard;
    if (path == RoutePaths.buyerDashboard) return RoutePaths.home;
    if (path.startsWith('/buyer/')) return RoutePaths.buyerDashboard;
    if (path == RoutePaths.investorDashboard) return RoutePaths.home;
    if (path.startsWith('/investor/')) return RoutePaths.investorDashboard;

    // Everything else (search, listing detail, shop, rate, account, support...) goes to the home screen.
    return RoutePaths.home;
  }
}
