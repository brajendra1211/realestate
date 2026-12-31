import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/widgets/my_plan_cards.dart';
import 'package:bayaestate_app/features/agent/subscription/agent_subscription_screen.dart';

/// A partner is asked for money only when there is no plan, it has ended, or 5 days or less are left.
void main() {
  Future<void> show(WidgetTester tester, {required bool prime, int? days}) async {
    tester.view.physicalSize = const Size(360, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final now = DateTime.now();
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        h.resolve(Response(requestOptions: o, statusCode: 200, data: o.path.endsWith('plans')
            ? [{'id': 'p', 'name': 'Channel Partner Plan', 'price': 9, 'durationDays': 30, 'referralAmount': 5}]
            : <String, dynamic>{
                'agentCode': 'PRO-1', 'primeStatus': prime, 'daysRemaining': days ?? 0,
                'currentSubscription': days == null ? null : {
                  'id': 's', 'planName': 'Channel Partner Plan', 'planPrice': 9,
                  'startDate': now.toIso8601String(), 'endDate': now.add(Duration(days: days)).toIso8601String(),
                },
              }));
      }));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: const AgentSubscriptionScreen()));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));
  }

  final pay = find.text('Pay ₹9');

  testWidgets('just paid: no pay button', (tester) async {
    await show(tester, prime: true, days: 30);
    expect(pay, findsNothing);
    expect(find.textContaining('Nothing to pay now'), findsOneWidget);
  });
  testWidgets('6 days left: not yet', (tester) async {
    await show(tester, prime: true, days: 6);
    expect(pay, findsNothing);
  });
  testWidgets('3 days left: renew, and the 3 days are kept', (tester) async {
    await show(tester, prime: true, days: 3);
    expect(pay, findsOneWidget);
    expect(find.textContaining('3 + 30 = 33 days'), findsOneWidget);
  });
  testWidgets('no plan, or ended: pay', (tester) async {
    await show(tester, prime: false);
    expect(pay, findsOneWidget);
    expect(find.textContaining('= 30 days'), findsNothing);
  });
  testWidgets('switched on by the company: nothing to pay', (tester) async {
    await show(tester, prime: true);
    expect(pay, findsNothing);
  });

  testWidgets('a plan card that is already open reloads after the payment', (tester) async {
    var paid = false;
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.resolve(Response(requestOptions: o, statusCode: 200, data: {
            'cards': [{'state': paid ? 'ACTIVE' : 'PAY', 'title': 'Plan', 'lines': <String>[]}],
          }))));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: const Scaffold(body: MyPlanCards())));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump();
    expect(find.text('Payment due'), findsOneWidget);
    paid = true;
    planChanged.value++;
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump();
    expect(find.text('Payment due'), findsNothing);
    expect(find.text('Plan active'), findsOneWidget);
  });
}
