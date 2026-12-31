import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/widgets/property_address_fields.dart';

/// Two boxes for a property's address: the location gives city, area and map point, and nobody can go on without a city.
void main() {
  final form = GlobalKey<FormState>();

  Future<void> show(WidgetTester tester, PropertyAddress value, {String? near}) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        final id = o.queryParameters['id'];
        h.resolve(Response(requestOptions: o, statusCode: 200, data: id == null
            ? [
                {'id': 'p1', 'main': 'Supertech Capetown', 'secondary': 'Sector 74, Noida, Uttar Pradesh'},
                {'id': 'p2', 'main': 'Galaxy Vega', 'secondary': 'Greater Noida, Uttar Pradesh'},
              ]
            : id == 'p1'
                ? {'city': 'Noida', 'cityId': 'c1', 'area': 'Sector 74', 'pincode': '201301', 'latitude': 28.57, 'longitude': 77.39}
                : {'city': 'Greater Noida', 'cityId': null, 'area': '', 'pincode': '', 'latitude': 28.6, 'longitude': 77.4}));
      }));
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light,
      home: Scaffold(body: Form(key: form, child: ListView(children: [PropertyAddressFields(value: value, near: near)]))),
    ));
  }

  Future<void> type(WidgetTester tester, String label, String text) async {
    await tester.enterText(find.widgetWithText(TextFormField, label), text);
    await tester.pump(const Duration(milliseconds: 350));
    await tester.pumpAndSettle();
  }

  testWidgets('a chosen location and a typed flat are all it takes', (tester) async {
    final a = PropertyAddress();
    await show(tester, a);
    expect(find.byType(TextFormField), findsNWidgets(2));
    await type(tester, 'Property location', 'super');
    await tester.tap(find.text('Supertech Capetown'));
    await tester.pumpAndSettle();
    await type(tester, 'Full address', 'Flat 302, Tower B, ');
    expect(form.currentState!.validate(), isTrue);
    expect((a.city, a.locality, a.point), ('Noida', 'Sector 74', '28.57,77.39'));
    expect(a.full, 'Flat 302, Tower B, Supertech Capetown, Sector 74, Noida, Uttar Pradesh 201301');

    // Another place: nothing of the first one stays behind, and without an area its own name is used.
    await type(tester, 'Property location', 'galaxy');
    expect((a.city, a.point), ('', null));
    await tester.tap(find.text('Galaxy Vega'));
    await tester.pumpAndSettle();
    expect((a.city, a.locality, a.point), ('Greater Noida', 'Galaxy Vega', '28.6,77.4'));
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(tester.takeException(), isNull);
  });

  testWidgets('without a choice the city is asked', (tester) async {
    final a = PropertyAddress();
    await show(tester, a);
    await type(tester, 'Property location', 'Some village');
    await type(tester, 'Full address', 'House 5');
    expect(form.currentState!.validate(), isFalse);
    await tester.pumpAndSettle();
    await type(tester, 'City', 'Dadri');
    expect(form.currentState!.validate(), isTrue);
    expect((a.city, a.locality, a.full), ('Dadri', 'Some village', 'House 5, Some village'));
  });

  testWidgets('what the owner already said is filled in, and a known city is not asked', (tester) async {
    final a = PropertyAddress(locality: 'Sector 62', city: 'Noida');
    await show(tester, a, near: 'Noida');
    expect((a.location.text, a.locality), ('Sector 62, Noida', 'Sector 62'));
    await type(tester, 'Property location', 'Sector 63');
    await type(tester, 'Full address', 'Sector 63 , plot 4');
    expect(form.currentState!.validate(), isTrue);
    expect((a.locality, a.full), ('Sector 63', 'Sector 63 , plot 4'));
  });
}
