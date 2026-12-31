import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/notifications/notification_bell.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/notifications/notifications_screen.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

void main() {
  final sent = <RequestOptions>[];
  setUp(() {
    sent.clear();
    unreadNotifications.value = 0;
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        sent.add(o);
        final data = o.method == 'POST'
            ? {'ok': true}
            : o.queryParameters.containsKey('count')
                ? {'unread': 2}
                : {
                    'at': '2026-12-31T10:00:00.000Z',
                    'items': [
                      {'id': '1', 'title': 'Property verified', 'body': 'Pay the fee', 'data': {'type': 'listing-request'}, 'read': false, 'createdAt': '2026-12-31T09:00:00.000Z'},
                      {'id': '2', 'title': 'Payout processed', 'body': 'Sent', 'data': null, 'read': true, 'createdAt': '2026-12-30T09:00:00.000Z'},
                    ],
                  };
        h.resolve(Response(requestOptions: o, statusCode: 200, data: jsonDecode(jsonEncode(data))));
      }));
  });

  Future<void> show(WidgetTester tester, Widget child, {bool signedIn = true}) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final auth = CustomerAuthProvider(AuthService(ApiClient.instance.dio))
      ..status = signedIn ? CustomerAuthStatus.loggedIn : CustomerAuthStatus.loggedOut
      ..role = 'BUYER'
      ..userId = 'u1';
    await tester.pumpWidget(ChangeNotifierProvider.value(value: auth, child: MaterialApp(theme: AppTheme.light, home: child)));
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
  }

  testWidgets('the bell has a red dot while something is new, and is not there for somebody signed out', (tester) async {
    await show(tester, const Scaffold(body: NotificationBell()));
    expect(find.byTooltip('Notifications, 2 new'), findsOneWidget);
    expect(tester.widget<Badge>(find.byType(Badge)).isLabelVisible, isTrue);
    unreadNotifications.value = 0;
    await tester.pump();
    expect(tester.widget<Badge>(find.byType(Badge)).isLabelVisible, isFalse);
  });

  testWidgets('signed out: no bell and nothing is asked', (tester) async {
    await show(tester, const Scaffold(body: NotificationBell()), signedIn: false);
    expect(find.byType(IconButton), findsNothing);
    expect(sent, isEmpty);
  });

  testWidgets('the list shows old and new, and opening it clears the dot', (tester) async {
    unreadNotifications.value = 1;
    await show(tester, const NotificationsScreen());
    expect(find.text('Property verified'), findsOneWidget);
    expect(find.text('Payout processed'), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('^New')), findsOneWidget);
    expect(sent.singleWhere((o) => o.method == 'POST').data, {'at': '2026-12-31T10:00:00.000Z'});
    expect(unreadNotifications.value, 0);
    // Only the one that has a screen can be tapped.
    expect(find.byIcon(Icons.chevron_right), findsOneWidget);
  });

  test('a saved notification opens its own screen', () {
    String? at(Map<String, dynamic> d, {bool partner = true}) => notificationLocation(d, partner: partner);
    expect(at({'type': 'buyer-interest'}), '/agent/buyer-leads');
    expect(at({'type': 'broadcast-chat', 'broadcastId': 'b', 'agentId': 'a', 'label': 'CP 1'}), '/agent/broadcast/chat/b/a?label=CP%201');
    expect(at({'type': 'listing-request'}), '/agent/owner-requests');
    expect(at({'type': 'listing-request'}, partner: false), '/owner/status');
    expect(at({'type': 'property-ring'}), isNull);
    expect(at({}), isNull);
  });
}
