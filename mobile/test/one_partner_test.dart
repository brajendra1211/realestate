import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/widgets/app_button.dart';
import 'package:bayaestate_app/features/consumer/listing_detail/listing_detail_screen.dart';
import 'package:bayaestate_app/providers/agent_auth_provider.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

/// One buyer, one partner: on another property a buyer sees their partner and no Buzzer. A partner opens another
/// partner's property for ₹1 and then has the number to call, but no booking or meeting buttons.
final _home = <String, Object?>{
  'id': 'l1', 'slug': 's1', 'title': '3 BHK with park view', 'description': 'Bright home', 'listingType': 'SALE', 'propertyType': 'APARTMENT',
  'price': 9800000, 'images': [], 'city': 'Noida', 'locality': 'Sector 62', 'unlocked': false, 'detailsLocked': false, 'unlockFee': 9,
};
final _open = <String, Object?>{
  ..._home, 'unlocked': true, 'exactAddress': 'B-12, Sector 62', 'agentCode': 'PRO-2', 'agentName': 'Partner B', 'agentPhone': '9000000002', 'canBuzz': false,
  'partners': [{'name': 'Partner B', 'code': 'PRO-2', 'shopName': 'Shop B', 'phone': '9000000002', 'role': 'LISTING'}],
};

void main() {
  final posts = <RequestOptions>[];
  setUp(posts.clear);

  Future<void> show(WidgetTester tester, Map<String, Object?> listing, {required bool partner}) async {
    tester.view.physicalSize = const Size(360, 3200);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        if (o.method == 'POST') posts.add(o);
        h.resolve(Response(requestOptions: o, statusCode: 200, data: listing));
      }));
    final auth = AuthService(Dio());
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AgentAuthProvider(auth)
          ..status = partner ? AuthStatus.loggedIn : AuthStatus.loggedOut
          ..role = partner ? 'AGENT' : null),
        ChangeNotifierProvider(create: (_) => CustomerAuthProvider(auth)
          ..status = partner ? CustomerAuthStatus.loggedOut : CustomerAuthStatus.loggedIn
          ..role = partner ? null : 'BUYER'),
      ],
      child: MaterialApp(theme: AppTheme.light, home: const ListingDetailScreen(slug: 's1')),
    ));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('meeting, directions and booking are full-width buttons of one size, close together', (tester) async {
    await show(tester, _open, partner: false);
    final at = [for (final label in ['Schedule meeting', 'Get directions', 'Book now']) tester.getRect(find.widgetWithText(AppButton, label))];
    for (final r in at) {
      expect(r.width, moreOrLessEquals(296));
      expect(r.height, moreOrLessEquals(at.first.height));
    }
    expect(at[1].top - at[0].bottom, moreOrLessEquals(8));
    expect(at[2].top - at[1].bottom, moreOrLessEquals(8));
  });

  testWidgets('a buyer with a partner sees that partner instead of the Buzzer', (tester) async {
    await show(tester, {..._open, 'yourPartner': {'name': 'Partner A', 'code': 'PRO-1', 'phone': '9000000001', 'waitingFor': 'X'}}, partner: false);
    expect(find.text('Partner A (PRO-1)'), findsOneWidget);
    expect(find.text('Call 9000000001'), findsOneWidget);
    expect(find.textContaining('Buzz'), findsNothing);
    // Everything the buyer paid for is still there.
    for (final text in ['B-12, Sector 62', 'Partner B (PRO-2)', '9000000002', 'Book now', 'Schedule meeting']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
  });

  testWidgets('the buyer changes their partner with a reason', (tester) async {
    await show(tester, {..._home, 'yourPartner': {'name': 'Partner A', 'code': 'PRO-1', 'phone': '9000000001', 'waitingFor': 'X'}}, partner: false);
    await tester.tap(find.text('Change channel partner'));
    await tester.pumpAndSettle();
    expect(find.byType(RadioListTile<String>), findsNWidgets(4));
    // Nothing is sent before a reason is chosen.
    await tester.tap(find.text('Change partner'));
    expect(posts, isEmpty);
    await tester.tap(find.text('Partner did not come to visit'));
    await tester.pump();
    await tester.tap(find.text('Change partner'));
    await tester.pumpAndSettle();
    expect(posts.single.path, '/api/buyer/change-partner');
    expect(posts.single.data, {'reason': 'NOT_COMING'});
  });

  testWidgets('a signed-in buyer rings without paying, and after a change is told why the button is back', (tester) async {
    await show(tester, {..._home, 'canBuzz': true, 'changing': true}, partner: false);
    expect(find.text('Unlock for ₹9'), findsOneWidget);
    expect(find.text('Buzzer – ring partners'), findsOneWidget);
    expect(find.textContaining('You left your earlier channel partner.'), findsOneWidget);
  });

  testWidgets('partners after the first are shown by name and code only', (tester) async {
    await show(tester, {
      ..._open,
      'partners': [..._open['partners']! as List, {'name': 'Partner C', 'code': 'PRO-3', 'shopName': 'Shop C', 'phone': null, 'role': 'ATTACHED'}],
    }, partner: false);
    expect(find.text('Partner C (PRO-3)'), findsOneWidget);
    expect(find.text('Also working on this property'), findsOneWidget);
    expect(find.text('Phone'), findsOneWidget);
  });

  testWidgets('a buyer whose buzzer is still open is told so', (tester) async {
    await show(tester, {..._home, 'yourPartner': {'waitingFor': 'Villa in Saket'}}, partner: false);
    expect(find.textContaining('Your buzzer for "Villa in Saket" is still open'), findsOneWidget);
    expect(find.text('Unlock for ₹9'), findsOneWidget);
  });

  testWidgets('a buyer without a partner can still press the Buzzer', (tester) async {
    await show(tester, {..._open, 'canBuzz': true}, partner: false);
    expect(find.text('Buzzer – ring partners'), findsOneWidget);
  });

  testWidgets('a partner opens the property with a credit', (tester) async {
    await show(tester, {..._home, 'unlockFee': 1}, partner: true);
    expect(find.text('Open with 1 credit'), findsOneWidget);
    expect(find.textContaining('Does your buyer like this property?'), findsOneWidget);
  });

  testWidgets('a partner who opened it can call the partner who has it', (tester) async {
    await show(tester, _open, partner: true);
    for (final text in ['B-12, Sector 62', 'Partner B (PRO-2)', '9000000002', 'Call', 'WhatsApp']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    for (final text in ['Book now', 'Schedule meeting', 'Rate this channel partner']) {
      expect(find.text(text), findsNothing, reason: text);
    }
  });
}
