import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/commissions/agent_commissions_screen.dart';
import 'package:bayaestate_app/features/agent/payouts/agent_payouts_screen.dart';

/// Every credit tells the partner who paid and for which property, on both screens that list them.
final _entries = [
  {
    'id': 'e1', 'type': 'UNLOCK_SPLIT', 'amount': 5, 'note': '50% of ₹9 unlock pass', 'createdAt': '2026-12-30T08:00:00.000Z',
    'payer': 'Priya Verma with a much longer full name', 'property': '4 BHK independent house with a long title that wraps to a second line', 'propertyCode': 'PROP-NOI-2026-1001',
  },
  // A shop QR payment has no property; a server that is not updated yet sends none of the three.
  {'id': 'e2', 'type': 'UNLOCK_SPLIT', 'amount': 5, 'note': 'shop QR unlock', 'createdAt': '2026-12-30T08:00:00.000Z', 'payer': '9000000004'},
  {'id': 'e3', 'type': 'BROKERAGE', 'amount': 5000, 'note': null, 'createdAt': '2026-12-30T08:00:00.000Z'},
];

void main() {
  for (final (name, screen) in [('Earnings', const AgentPayoutsScreen()), ('Commissions', const AgentCommissionsScreen())]) {
    testWidgets('$name: payer, property and code', (tester) async {
      tester.view.physicalSize = const Size(360, 2400);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = 1.3;
      addTearDown(tester.view.reset);
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
        ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.resolve(Response(requestOptions: o, statusCode: 200, data: {
              'walletBalance': 10, 'earnings': _entries, 'entries': _entries, 'totals': {'UNLOCK_SPLIT': 10},
            }))));
      await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: screen));
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('From: Priya Verma with a much longer full name'), findsOneWidget);
      expect(find.textContaining('4 BHK independent house'), findsOneWidget);
      expect(find.text('PROP-NOI-2026-1001'), findsOneWidget);
      expect(find.text('From: 9000000004'), findsOneWidget);
      expect(find.textContaining('From:'), findsNWidgets(2));
      expect(tester.takeException(), isNull);
    });
  }
}
