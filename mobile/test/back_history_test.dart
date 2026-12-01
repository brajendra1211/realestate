import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bayaestate_app/core/router/back_dispatcher.dart';

/// Back must behave like "previous window": each press returns to the screen you were on before.
void main() {
  testWidgets('back walks through the visited screens in reverse, skipping sign-in steps', (tester) async {
    final router = GoRouter(
      initialLocation: '/',
      routes: [
        for (final p in ['/', '/search', '/agent/login', '/agent/dashboard', '/agent/payouts', '/agent/more'])
          GoRoute(path: p, builder: (_, _) => Scaffold(body: Text('screen $p'))),
      ],
    );
    final messengerKey = GlobalKey<ScaffoldMessengerState>();
    final dispatcher = AppBackDispatcher(router, messengerKey);

    await tester.pumpWidget(MaterialApp.router(routerConfig: router, scaffoldMessengerKey: messengerKey));

    Future<void> go(String p) async {
      router.go(p);
      await tester.pumpAndSettle();
    }

    String here() => router.routerDelegate.currentConfiguration.uri.path;

    await go('/search');
    await go('/agent/login'); // a sign-in step: never returned to
    await go('/agent/dashboard');
    await go('/agent/payouts');
    await go('/agent/more');
    expect(here(), '/agent/more');

    expect(dispatcher.goBackOnce(), isTrue);
    await tester.pumpAndSettle();
    expect(here(), '/agent/payouts');

    expect(dispatcher.goBackOnce(), isTrue);
    await tester.pumpAndSettle();
    expect(here(), '/agent/dashboard');

    // The sign-in screen is skipped: back from the dashboard lands on Explore, not on the login form.
    expect(dispatcher.goBackOnce(), isTrue);
    await tester.pumpAndSettle();
    expect(here(), '/search');

    expect(dispatcher.goBackOnce(), isTrue);
    await tester.pumpAndSettle();
    expect(here(), '/');

    // Nothing left: the home screen is the top.
    expect(dispatcher.goBackOnce(), isFalse);
  });
}
