import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/buyer/dashboard/buyer_dashboard_screen.dart';
import 'package:bayaestate_app/features/owner/owner_status_screen.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

/// An owner and a buyer see each property with its details, the partner assigned to it and the step it is on.
Map<String, Object?> _step(String label, {String? at, String? text}) => {'label': label, 'done': at != null, 'at': at, 'text': text};

final _request = <String, Object?>{
  'id': 'r1', 'status': 'ACCEPTED', 'statusLabel': 'Partner will verify', 'purpose': 'RENT', 'plan': 'BASIC', 'amount': 249, 'city': 'Noida', 'locality': 'Sector 74',
  'formToken': 'f', 'statusToken': 's', 'partnerName': 'Asha Verma', 'partnerPhone': '9000000001', 'payment': {'state': 'FREE', 'lines': ['Nothing to pay now.']},
};
final _journey = <String, Object?>{
  'title': '3 BHK Flat in Sector 74', 'image': null, 'partnerCode': 'AGT-1', 'partnerShop': 'Verma Realty', 'partnerSince': '2026-12-28T10:00:00.000Z',
  'details': [['Property type', 'Flat'], ['Address', 'Flat 302, Tower B, Supertech Capetown, Sector 74, Noida']],
  'steps': [_step('Request sent', at: '2026-12-28T09:00:00.000Z'), _step('Channel partner assigned', at: '2026-12-28T10:00:00.000Z'), _step('Property visited and verified', text: 'Asha Verma will call you.'), _step('Live')],
};
final _partner = {'name': 'Asha Verma', 'code': 'AGT-1', 'shopName': null, 'phone': '9000000001', 'since': '2026-12-28T10:00:00.000Z'};
final _buyer = <String, Object?>{
  'user': {'id': 'b', 'name': 'Ravi', 'phone': '9000000105', 'email': null}, 'savedProperties': [], 'enquiries': [], 'currentAgent': null, 'switchGate': null,
};

void main() {
  Future<void> show(WidgetTester tester, Widget screen, Map<String, Object?> replies) async {
    tester.view.physicalSize = const Size(360, 5000);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        final data = replies[o.path];
        data == null ? h.reject(DioException(requestOptions: o)) : h.resolve(Response(requestOptions: o, statusCode: 200, data: data));
      }));
    await tester.pumpWidget(ChangeNotifierProvider(
      create: (_) => CustomerAuthProvider(AuthService(Dio()))..status = CustomerAuthStatus.loggedIn,
      child: MaterialApp(theme: AppTheme.light, home: Scaffold(body: screen)),
    ));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('owner: details, partner and steps of a listed property', (tester) async {
    await show(tester, const OwnerStatusScreen(), {'/api/owner/requests': {'requests': [{..._request, ..._journey}]}});
    for (final text in ['3 BHK Flat in Sector 74', 'Flat 302, Tower B, Supertech Capetown, Sector 74, Noida', 'Asha Verma (AGT-1)', 'Verma Realty', 'Property visited and verified', 'Asha Verma will call you.', 'Call Asha Verma', 'Change partner']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    expect(find.text('Paid & live'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('owner: a server without the new fields still shows the four steps', (tester) async {
    await show(tester, const OwnerStatusScreen(), {'/api/owner/requests': {'requests': [_request]}});
    expect(find.text('Paid & live'), findsOneWidget);
    expect(find.textContaining('Asha Verma accepted'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('buyer: their partner, the homes they asked about and the visit', (tester) async {
    await show(tester, const BuyerDashboardScreen(), {
      '/api/buyer/dashboard': {
        ..._buyer, 'yourPartner': {..._partner, 'waitingFor': 'X'},
        'properties': [{'slug': 's1', 'title': '3 BHK builder floor', 'image': null, 'code': 'PROP-1', 'statusLabel': 'Partner found', 'partner': _partner, 'details': [['Price', '₹1,10,00,000']], 'steps': [_step('Asked about it', at: '2026-12-28T09:00:00.000Z'), _step('Visit fixed', text: 'Call Asha Verma and choose a time to see it.')]}],
      },
      '/api/buyer/appointments': [{'id': 'v', 'agent': {'agentCode': 'AGT-1', 'user': {'name': 'Asha Verma', 'phone': '9000000001'}}, 'propertyTitle': 'Garden villa', 'scheduledAt': '2026-12-31T10:00:00.000Z', 'status': 'SCHEDULED'}],
    });
    for (final text in ['Homes you asked about (1)', '3 BHK builder floor', '₹1,10,00,000', 'Call Asha Verma and choose a time to see it.', 'Open property', 'Garden villa', 'Change channel partner']) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    expect(find.text('Asha Verma (AGT-1)'), findsNWidgets(2));
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('buyer: still looking for a partner', (tester) async {
    await show(tester, const BuyerDashboardScreen(), {'/api/buyer/dashboard': {..._buyer, 'yourPartner': {'waitingFor': 'Garden villa'}, 'properties': []}, '/api/buyer/appointments': []});
    expect(find.text('Not assigned yet.'), findsOneWidget);
    expect(find.textContaining('Your buzzer for "Garden villa" is still open'), findsOneWidget);
    expect(find.text('Change channel partner'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
}
