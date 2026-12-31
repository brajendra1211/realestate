import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/router/route_paths.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/consumer/qr_scanner/scan_choice_screen.dart';

/// After a partner's QR is scanned: Buy, Rent, Sell, Rent Out, Channel Partner, one below the other, each opening its own account.
void main() {
  setUpAll(() => ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://localhost:1')));

  const opens = {
    'Buy': '/qr-scanner?code=PRO-1&for=buy',
    'Rent': '/qr-scanner?code=PRO-1&for=rent',
    'Sell': '/owner/start?purpose=SELL&partner=PRO-1',
    'Rent Out': '/owner/start?purpose=RENT&partner=PRO-1',
    'Channel Partner': '/agent/register?ref=PRO-1',
  };

  for (final entry in opens.entries) {
    testWidgets('${entry.key} opens ${entry.value}', (tester) async {
      tester.view.physicalSize = const Size(360, 1400);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = 1.4;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

      String? opened;
      Widget landed(BuildContext context, GoRouterState state) {
        opened = state.uri.toString();
        return const SizedBox();
      }

      final router = GoRouter(
        initialLocation: RoutePaths.scanChoicePath('PRO-1', 'Shop & Sons'),
        routes: [
          GoRoute(
            path: RoutePaths.scanChoice,
            builder: (context, state) => ScanChoiceScreen(agentCode: state.pathParameters['agentCode']!, shop: state.uri.queryParameters['shop']!),
          ),
          GoRoute(path: RoutePaths.qrScanner, builder: landed),
          GoRoute(path: RoutePaths.ownerStart, builder: landed),
          GoRoute(path: RoutePaths.agentRegister, builder: landed),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(MaterialApp.router(theme: AppTheme.light, routerConfig: router));
      await tester.pumpAndSettle();
      expect(find.text('Shop & Sons'), findsOneWidget);

      final tops = [for (final label in opens.keys) tester.getTopLeft(find.text(label)).dy];
      expect(tops, [...tops]..sort(), reason: 'the cards stand one below the other in this order');

      await tester.tap(find.text(entry.key));
      await tester.pumpAndSettle();
      expect(opened, entry.value);
    });
  }
}
