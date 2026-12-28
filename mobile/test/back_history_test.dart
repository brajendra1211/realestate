import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bayaestate_app/core/router/back_dispatcher.dart';
import 'package:bayaestate_app/core/router/tab_roots.dart';
import 'package:bayaestate_app/core/widgets/back_app_bar.dart';

/// Back must behave like "previous window", and a panel must never close the whole app on back.
void main() {
  late GoRouter router;
  late AppBackDispatcher dispatcher;

  Future<void> boot(WidgetTester tester) async {
    router = GoRouter(
      initialLocation: '/',
      routes: [
        for (final p in ['/', '/search', '/account', '/support', '/agent/login', '/agent/dashboard', '/agent/payouts', '/agent/visits', '/agent/listings'])
          GoRoute(path: p, builder: (_, _) => Scaffold(body: Text('screen $p'))),
      ],
    );
    final messengerKey = GlobalKey<ScaffoldMessengerState>();
    dispatcher = AppBackDispatcher(router, messengerKey);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router, scaffoldMessengerKey: messengerKey));
  }

  Future<void> go(WidgetTester tester, String p) async {
    router.go(p);
    await tester.pumpAndSettle();
  }

  Future<bool> back(WidgetTester tester) async {
    final r = dispatcher.goBackOnce();
    await tester.pumpAndSettle();
    return r;
  }

  String here() => router.routerDelegate.currentConfiguration.uri.path;

  testWidgets('non-tab screens go back one by one, skipping sign-in steps', (tester) async {
    await boot(tester);
    await go(tester, '/support');
    await go(tester, '/agent/login'); // a sign-in step: never returned to
    await go(tester, '/agent/payouts');
    await go(tester, '/agent/visits');

    expect(await back(tester), isTrue);
    expect(here(), '/agent/payouts');
    expect(await back(tester), isTrue);
    expect(here(), '/support'); // the login form was skipped
    expect(await back(tester), isTrue);
    expect(here(), '/');
    expect(await back(tester), isFalse); // Home is the top: the caller shows "press back again to exit"
  });

  testWidgets('inside the partner panel back never closes the app: tab -> first tab -> public Home', (tester) async {
    await boot(tester);
    dispatcher.partnerSignedIn = () => true;
    await go(tester, '/agent/dashboard');
    await go(tester, '/agent/listings');
    await go(tester, '/account'); // Profile is the partner bar's last tab

    expect(await back(tester), isTrue);
    expect(here(), '/agent/dashboard'); // first tab of the partner bar
    expect(await back(tester), isTrue);
    expect(here(), '/'); // out of the panel, onto the public Home
    expect(await back(tester), isFalse); // only now does back offer to leave the app
  });

  testWidgets('a customer goes from Profile back to the public Home', (tester) async {
    await boot(tester);
    await go(tester, '/account');
    expect(await back(tester), isTrue);
    expect(here(), '/');
  });

  // If this one never ends, BackAppBar is asking GoRouterState.of on a page the router does not know.
  testWidgets('a page opened with Navigator.push inside the shell opens, and both the arrow and the phone back button close it', (tester) async {
    router = GoRouter(routes: [
      ShellRoute(
        builder: (_, _, child) => child,
        routes: [GoRoute(path: '/', builder: (_, _) => const Scaffold(body: Text('list')))],
      ),
    ]);
    final messengerKey = GlobalKey<ScaffoldMessengerState>();
    dispatcher = AppBackDispatcher(router, messengerKey);
    await tester.pumpWidget(MaterialApp.router(
      routerDelegate: router.routerDelegate,
      routeInformationParser: router.routeInformationParser,
      routeInformationProvider: router.routeInformationProvider,
      backButtonDispatcher: dispatcher,
      scaffoldMessengerKey: messengerKey,
    ));
    for (final close in [() => tester.tap(find.byTooltip('Back')), dispatcher.didPopRoute]) {
      Navigator.of(tester.element(find.text('list'))).push(
        MaterialPageRoute<void>(builder: (_) => const Scaffold(appBar: BackAppBar(title: Text('form')))),
      );
      await tester.pumpAndSettle();
      expect(find.text('form'), findsOneWidget);
      await close();
      await tester.pumpAndSettle();
      expect(find.text('form'), findsNothing);
      expect(find.text('list'), findsOneWidget);
    }
  });

  test('the bar is the same everywhere: Home first, Profile last, and every screen lights one tab', () {
    for (final partner in [true, false]) {
      final bar = PanelTabs.barFor(partner: partner);
      expect(bar.length, 5);
      expect(bar.first.label, 'Home');
      expect(bar.last.path, '/account');
      for (var i = 0; i < bar.length; i++) {
        expect(PanelTabs.indexFor(bar[i].path, partner: partner), i, reason: bar[i].path);
      }
    }
    expect(PanelTabs.indexFor('/buyer/dashboard', partner: false), 3);
    expect(PanelTabs.indexFor('/owner/status', partner: false), 3);
    expect(PanelTabs.indexFor('/listing/some-home', partner: false), 1);
    expect(PanelTabs.indexFor('/buyer/login', partner: false), 4);
  });
}
