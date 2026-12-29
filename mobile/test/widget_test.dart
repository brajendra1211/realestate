import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/splash/splash_screen.dart';
import 'package:bayaestate_app/core/config/app_brand.dart';
import 'package:bayaestate_app/providers/agent_auth_provider.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

void main() {
  testWidgets('Splash screen shows the logo then routes home',
      (WidgetTester tester) async {
    // The splash asks the notifications plugin whether a ring notification launched the app;
    // there is no real platform in a widget test, so answer "no" from a fake channel.
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    AndroidFlutterLocalNotificationsPlugin.registerWith();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      const MethodChannel('dexterous.com/flutter/local_notifications'),
      (call) async => null,
    );
    final auth = AuthService(Dio());
    final agentAuth = AgentAuthProvider(auth);
    final customerAuth = CustomerAuthProvider(auth);
    final router = GoRouter(
      initialLocation: '/splash',
      routes: [
        GoRoute(
          path: '/splash',
          builder: (context, state) => const SplashScreen(),
        ),
        GoRoute(
          path: '/',
          builder: (context, state) =>
              const Scaffold(body: Center(child: Text('Home'))),
        ),
      ],
    );

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AgentAuthProvider>.value(value: agentAuth),
          ChangeNotifierProvider<CustomerAuthProvider>.value(value: customerAuth),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light,
          routerConfig: router,
        ),
      ),
    );

    expect(find.bySemanticsLabel(AppBrand.name), findsOneWidget);

    // Flush the splash screen's bootstrap timer (session check + minimum
    // splash delay) and let it navigate to home.
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();

    expect(find.text('Home'), findsOneWidget);
    debugDefaultTargetPlatformOverride = null;
  });
}
