import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/consumer/listing_detail/listing_detail_screen.dart';
import 'package:bayaestate_app/providers/agent_auth_provider.dart';
import 'package:bayaestate_app/providers/customer_auth_provider.dart';
import 'package:bayaestate_app/services/auth_service.dart';

/// Price, location, basic specs, property details, infrastructure and amenities: from top to bottom, nothing twice.
void main() {
  Future<void> show(WidgetTester tester, List<Map<String, Object?>> specs) async {
    tester.view.physicalSize = const Size(360, 3200);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(
        onRequest: (o, h) => h.resolve(Response(requestOptions: o, statusCode: 200, data: <String, Object?>{
          'id': 'l1', 'slug': 's1', 'title': 'Corner shop on main road', 'description': 'Bright shop', 'listingType': 'SALE', 'propertyType': 'SHOP',
          'price': 9800000, 'images': [], 'city': 'Noida', 'locality': 'Sector 62', 'bedrooms': 3, 'amenities': 'Lift, Visitor parking', 'specs': specs,
          'unlocked': false, 'detailsLocked': false, 'unlockFee': 9,
        })),
      ));
    final auth = AuthService(Dio());
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AgentAuthProvider(auth)..status = AuthStatus.loggedOut),
        ChangeNotifierProvider(create: (_) => CustomerAuthProvider(auth)
          ..status = CustomerAuthStatus.loggedIn
          ..role = 'BUYER'),
      ],
      child: MaterialApp(theme: AppTheme.light, home: const ListingDetailScreen(slug: 's1')),
    ));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));
  }

  void inOrder(WidgetTester tester, List<String> texts) {
    final tops = [for (final t in texts) tester.getTopLeft(find.text(t)).dy];
    expect(tops, [...tops]..sort());
    expect(tops.toSet().length, tops.length);
  }

  testWidgets('sections follow each other in the agreed order', (tester) async {
    await show(tester, [
      {'label': 'Society', 'value': 'Green Park', 'section': 'Basic specs'},
      {'label': 'Bedrooms', 'value': '3', 'section': 'Basic specs'},
      {'label': 'Position', 'value': 'Corner shop (2 sides open)', 'section': 'Property details'},
      {'label': 'Power load & backup', 'value': 'Yes', 'section': 'Infrastructure & amenities'},
    ]);
    inOrder(tester, [
      'Sector 62, Noida', 'Corner shop on main road', 'Basic specs', 'Society', 'Bedrooms', 'Property details', 'Position',
      'Infrastructure & amenities', 'Power load & backup', 'Lift', 'Description',
    ]);
    expect(find.text('3 BHK'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a server without sections still shows every detail', (tester) async {
    await show(tester, [{'label': 'Pin code', 'value': '201301'}]);
    inOrder(tester, ['Sector 62, Noida', '3 BHK', 'Property details', 'Pin code', 'Infrastructure & amenities', 'Lift', 'Description']);
  });
}
