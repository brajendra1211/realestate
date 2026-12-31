import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/notifications/push_notifications.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/broadcast/agent_broadcast_list_screen.dart';
import 'package:bayaestate_app/features/agent/broadcast/broadcast_create_screen.dart';
import 'package:bayaestate_app/features/agent/deals/agent_deal_detail_screen.dart';
import 'package:bayaestate_app/features/agent/find/agent_find_screen.dart';
import 'package:bayaestate_app/features/agent/requirements/requirement_board_screen.dart';
import 'package:bayaestate_app/features/agent/tasks/daily_task_screen.dart';
import 'package:bayaestate_app/features/buyer/dispatch/buy_requirement_screen.dart';
import 'package:bayaestate_app/models/broadcast.dart';
import 'package:bayaestate_app/models/deal.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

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

  const need = {'title': '3 BHK Flat to buy', 'where': 'Sector 62, Noida', 'rows': [['Budget', 'Up to ₹90 Lac'], ['Best time to call', 'Evening']]};

  testWidgets('the board shows every answer; a client taken stays with the number', (tester) async {
    await show(tester, const RequirementBoardScreen(), {
      'GET /api/agent/requirement-board': {
        'items': [{'id': 'r1', ...need, 'createdAt': '2026-12-30T08:00:00.000Z', 'distanceKm': 4.2, 'highPriority': true}],
        'taken': [{'id': 't1', ...need, 'takenAt': '2026-12-30T08:00:00.000Z', 'clientName': 'Ravi', 'clientPhone': '9000000188'}],
      },
    });
    expect(find.text('Up to ₹90 Lac'), findsOneWidget);
    expect(find.text('Sector 62, Noida · 4.2 km away'), findsOneWidget);
    expect(find.text('Ravi'), findsNothing);
    await tester.tap(find.text('Take this client'));
    await settle(tester);
    expect(sent.any((o) => o.path == '/api/agent/requirement-board/r1/fulfil'), isTrue);
    // The number is on the list it moved to.
    expect(find.text('Ravi'), findsOneWidget);
    expect(find.text('9000000188'), findsOneWidget);
    expect(find.text('WhatsApp'), findsOneWidget);
    // Nothing taken, nothing open.
    await tester.pumpWidget(const SizedBox());
    await show(tester, const RequirementBoardScreen(), {'GET /api/agent/requirement-board': {'items': []}});
    expect(find.text('No open requirements in your area right now.'), findsOneWidget);
  });

  testWidgets('a rent client is taken from Daily Task', (tester) async {
    await show(tester, const DailyTaskScreen(), {
      'GET /api/agent/tasks': {
        'items': [{'id': 'd1', 'accepted': false, ...need, 'title': 'Flat on rent'}, {'id': 'd2', 'accepted': true, ...need, 'clientName': 'Neha', 'clientPhone': '9000000177'}],
      },
    });
    expect(find.text('Flat on rent'), findsOneWidget);
    expect(find.text('9000000177'), findsOneWidget);
    await tester.tap(find.text('Take this client'));
    await settle(tester);
    expect(sent.any((o) => o.method == 'POST' && o.path == '/api/agent/tasks'), isTrue);
  });

  testWidgets('another partner\'s property opens with a credit and then shows the partner', (tester) async {
    Map<String, Object?> home(String id, {Map<String, Object?>? partner}) => {
          'id': id, 'slug': 's-$id', 'title': 'Home $id', 'price': 9000000, 'rent': false, 'kind': '3 BHK Flat', 'where': 'Sector 62, Noida', 'propertyCode': 'PROP-NOI-2026-$id',
          'photo': null, 'address': partner == null ? null : 'Flat 12, Tower B', 'partner': partner,
        };
    final replies = <String, Object?>{
      'GET /api/agent/property-search': {
        'credits': 3, 'packPrice': 100, 'packCredits': 10,
        'items': [home('1'), home('2', partner: {'name': 'Suresh', 'code': 'PRO-7', 'phone': '9000000166', 'shop': 'Sector 62 Homes'}), {...home('3'), 'booked': true}],
      },
    };
    await show(tester, const AgentFindScreen(), replies);
    expect(find.text('3 credits left'), findsOneWidget);
    expect(find.text('Suresh (PRO-7)'), findsOneWidget);
    expect(find.text('9000000166'), findsOneWidget);
    expect(find.text('Flat 12, Tower B'), findsOneWidget);
    // A booked one is listed and marked, with nothing to spend a credit on.
    await tester.scrollUntilVisible(find.text('This property is already booked.'), 200, scrollable: find.byType(Scrollable).first);
    expect(find.text('Booked'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Open with 1 credit'), -200, scrollable: find.byType(Scrollable).first);
    expect(find.text('Open with 1 credit'), findsOneWidget);

    await tester.tap(find.text('Open with 1 credit'));
    await settle(tester);
    final post = sent.singleWhere((o) => o.method == 'POST');
    expect((post.path, '${post.data}'), ('/api/listings/s-1/unlock', '{useCredit: true}'));

    await tester.enterText(find.byType(TextField), 'sector 62');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await settle(tester);
    expect(sent.last.queryParameters['q'], 'sector 62');

    // No credits: the server's own words are shown.
    replies['POST /api/listings/s-1/unlock'] = 'You have no credits left. Recharge ₹100 for 10 credits.';
    await tester.pumpWidget(const SizedBox());
    await show(tester, const AgentFindScreen(), replies);
    await tester.tap(find.text('Open with 1 credit'));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.textContaining('You have no credits left'), findsOneWidget);
  });

  testWidgets('a buyer can switch between rent and buy in one form', (tester) async {
    tester.view.physicalSize = const Size(360, 1600);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.resolve(Response(requestOptions: o, statusCode: 200, data: {'fee': 9}))));
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(ChangeNotifierProvider(
      create: (_) => CustomerAuthProvider(AuthService(ApiClient.instance.dio)),
      child: MaterialApp(theme: AppTheme.light, home: const BuyRequirementScreen(rent: true, initialMin: 10000)),
    ));
    await settle(tester);
    expect(find.text('Within 15 days'), findsOneWidget);
    await tester.tap(find.text('Buy'));
    await settle(tester);
    expect(find.text('Within 15 days'), findsNothing);
    expect(find.text('When do you want to buy'), findsOneWidget);
    expect(find.text('Min budget'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  test('a tapped notification opens its own screen, and that screen exists', () {
    expect(incomingRingLocation({'type': 'broadcast'}), '/agent/broadcast?tab=nearby');
    expect(incomingRingLocation({'type': 'broadcast-chat', 'broadcastId': 'b', 'agentId': 'a', 'label': 'PRO 1'}), '/agent/broadcast/chat/b/a?label=PRO%201');
    expect(incomingRingLocation({'type': 'deal'}), '/agent/deals');
    expect(incomingRingLocation({'type': 'requirement'}), '/agent/requirement-board');
    expect(incomingRingLocation({'type': 'property-ring', 'propertyId': 'p'}), startsWith('/agent/incoming-ring?propertyId=p'));
    expect(File('lib/core/router/app_router.dart').readAsStringSync(), contains(r"'${RoutePaths.agentBroadcast}/chat/:id/:agentId'"));
  });
}
