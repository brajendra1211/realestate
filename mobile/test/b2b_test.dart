import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/notifications/push_notifications.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/broadcast/agent_broadcast_list_screen.dart';
import 'package:bayaestate_app/features/agent/broadcast/broadcast_create_screen.dart';
import 'package:bayaestate_app/features/agent/deals/agent_deal_detail_screen.dart';
import 'package:bayaestate_app/features/agent/requirements/requirement_board_screen.dart';
import 'package:bayaestate_app/models/broadcast.dart';
import 'package:bayaestate_app/models/deal.dart';

/// Partner to partner: answering a requirement opens its chat, a deal stops at the agreement for a partner,
/// and a client taken from the board keeps their number on the screen.
Map<String, Object?> _need(String id, {bool responded = false, String txn = 'BUY', String status = 'OPEN', num? km = 4.2}) => {
      'id': id, 'agentId': 'poster', 'agent': {'agentCode': 'PRO-1'}, 'flatSize': '2BHK', 'txnType': txn, 'budgetMin': 5000000, 'budgetMax': 8000000,
      'radiusKm': 99999, 'status': status, 'createdAt': '2026-12-30T08:00:00.000Z', 'society': 'Sector 62', 'distanceKm': km, 'responded': responded,
    };
Deal _deal(String status) => Deal.fromJson({
      'id': 'd1', 'dealValue': 6000000, 'status': status, 'statusReason': 'Why it is here.', 'dealDate': '2026-12-30T08:00:00.000Z', 'createdAt': '2026-12-30T08:00:00.000Z', 'updatedAt': '2026-12-30T08:00:00.000Z',
    });

void main() {
  final sent = <RequestOptions>[];
  setUp(sent.clear);

  Future<void> show(WidgetTester tester, Widget screen, [Map<String, Object?> replies = const {}]) async {
    tester.view.physicalSize = const Size(360, 1600);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        sent.add(o);
        final data = replies['${o.method} ${o.path}'];
        if (data is String) {
          return h.reject(DioException(requestOptions: o, response: Response(requestOptions: o, statusCode: 400, data: {'error': data})));
        }
        h.resolve(Response(requestOptions: o, statusCode: 200, data: data ?? []));
      }));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: screen));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));
  }

  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
  }

  testWidgets('answering opens the chat; a refused message stays typed and says why', (tester) async {
    await show(tester, const AgentBroadcastListScreen(nearby: true), {
      'GET /api/agent/broadcast': [_need('b1'), _need('b2', responded: true, status: 'CLOSED', km: null), _need('b3', txn: 'SELL')],
      'POST /api/agent/broadcast/b1/chat/poster': 'This message could not be sent today.',
    });
    expect(find.text('Wants to buy · 2BHK'), findsNWidgets(2));
    expect(find.text('I have a buyer'), findsOneWidget);
    expect(find.text('Open chat'), findsOneWidget);
    expect(find.textContaining('null'), findsNothing);

    await tester.tap(find.text('I have this property'));
    await settle(tester);
    expect(sent.any((o) => o.path == '/api/agent/broadcast/b1/respond'), isTrue);
    expect(find.text('Chat · PRO-1'), findsOneWidget);
    expect(PushNotifications.openChat, 'b1/poster');

    await tester.enterText(find.byType(TextField), 'Hello');
    await tester.tap(find.byIcon(Icons.send_rounded));
    await settle(tester);
    expect(find.text('This message could not be sent today.'), findsOneWidget);
    expect(find.text('Hello'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    expect(PushNotifications.openChat, isNull);
  });

  testWidgets('radius is 5, 10, 15 km or unlimited', (tester) async {
    await show(tester, const BroadcastCreateScreen());
    await tester.tap(find.text('5 km'));
    await settle(tester);
    for (final label in ['10 km', '15 km', 'Unlimited']) {
      expect(find.text(label), findsWidgets);
    }
    expect(find.text('1 km'), findsNothing);
    expect(Broadcast.radii, [5, 10, 15, 99999]);
  });

  testWidgets('a wrong budget is caught before sending', (tester) async {
    await show(tester, const BroadcastCreateScreen());
    await tester.enterText(find.widgetWithText(TextFormField, 'Budget min'), '900');
    await tester.enterText(find.widgetWithText(TextFormField, 'Budget max'), '500');
    await tester.tap(find.text('Send to channel partners'));
    await settle(tester);
    expect(find.text('Must be more than the minimum'), findsOneWidget);
    expect(sent.where((o) => o.method == 'POST'), isEmpty);
  });

  testWidgets('a partner cannot mark the registry', (tester) async {
    await show(tester, AgentDealDetailScreen(dealId: 'd1', initial: _deal('TOKEN_RECEIVED')));
    expect(find.text('Mark: Agreement done'), findsOneWidget);
    expect(find.text('Cancel deal'), findsOneWidget);
    for (final status in ['AGREEMENT_DONE', 'REGISTRY_COMPLETED', 'CLOSED', 'CANCELLED']) {
      await tester.pumpWidget(const SizedBox());
      await show(tester, AgentDealDetailScreen(dealId: 'd1', initial: _deal(status)));
      expect(find.textContaining('Mark:'), findsNothing, reason: status);
      expect(find.text('Cancel deal'), findsNothing, reason: status);
      expect(find.text('Why it is here.'), findsOneWidget);
    }
  });

  testWidgets('a client taken from the board stays with the number', (tester) async {
    await show(tester, const RequirementBoardScreen(), {
      'GET /api/agent/requirement-board': {
        'items': [],
        'taken': [{'id': 't1', 'clientName': 'Ravi', 'clientPhone': '9000000188', 'propertyType': 'APARTMENT', 'bhk': 3, 'where': 'Sector 62, Noida', 'budget': ''}],
      },
    });
    expect(find.text('Ravi'), findsOneWidget);
    expect(find.text('9000000188'), findsOneWidget);
    expect(find.text('3 BHK · APARTMENT · Sector 62, Noida'), findsOneWidget);
    // A server that is not updated yet sends no list of taken clients.
    await tester.pumpWidget(const SizedBox());
    await show(tester, const RequirementBoardScreen(), {'GET /api/agent/requirement-board': {'items': []}});
    expect(find.text('Clients you took'), findsNothing);
  });

  test('a tapped notification opens its own screen, and that screen exists', () {
    expect(incomingRingLocation({'type': 'broadcast'}), '/agent/broadcast?tab=nearby');
    expect(incomingRingLocation({'type': 'broadcast-chat', 'broadcastId': 'b', 'agentId': 'a', 'label': 'PRO 1'}), '/agent/broadcast/chat/b/a?label=PRO%201');
    expect(incomingRingLocation({'type': 'deal'}), '/agent/deals');
    expect(incomingRingLocation({'type': 'property-ring', 'propertyId': 'p'}), startsWith('/agent/incoming-ring?propertyId=p'));
    expect(File('lib/core/router/app_router.dart').readAsStringSync(), contains(r"'${RoutePaths.agentBroadcast}/chat/:id/:agentId'"));
  });
}
