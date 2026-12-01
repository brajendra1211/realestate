import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bayaestate_app/core/router/back_dispatcher.dart';

/// Back must behave like "previous window", and a panel must never close the whole app on back.
void main() {
  late GoRouter router;
  late AppBackDispatcher dispatcher;

  Future<void> boot(WidgetTester tester) async {
    router = GoRouter(
      initialLocation: '/',
      routes: [
        for (final p in ['/', '/search', '/account', '/support', '/agent/login', '/agent/dashboard', '/agent/payouts', '/agent/visits', '/agent/listings', '/agent/more'])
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
    await go(tester, '/account');
    await go(tester, '/agent/dashboard');
    await go(tester, '/agent/listings');
    await go(tester, '/agent/more');

    expect(await back(tester), isTrue);
    expect(here(), '/agent/dashboard'); // first tab of the partner bar
    expect(await back(tester), isTrue);
    expect(here(), '/'); // out of the panel, onto the public Home
    expect(await back(tester), isFalse); // only now does back offer to leave the app
  });
}
