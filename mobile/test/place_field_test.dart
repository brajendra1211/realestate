import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/widgets/place_field.dart';

/// The address box: what is asked while typing, what a choice fills in, and when the map point is dropped again.
void main() {
  final asked = <Map<String, dynamic>>[];
  late TextEditingController address, area, city;
  late PlacePick pick;

  setUp(() {
    asked.clear();
    address = TextEditingController();
    area = TextEditingController();
    city = TextEditingController();
    pick = PlacePick();
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        asked.add(o.queryParameters);
        final id = o.queryParameters['id'];
        final Object data = id == null
            ? [
                {'id': 'p1', 'main': 'Supertech Capetown', 'secondary': 'Sector 74, Noida, Uttar Pradesh'},
                {'id': 'p2', 'main': 'Rampur', 'secondary': 'Uttar Pradesh'},
              ]
            : id == 'p1'
                ? {'city': 'Noida', 'cityId': 'c1', 'area': 'Sector 74', 'pincode': '201301', 'latitude': 28.57, 'longitude': 77.39}
                : {'city': 'Rampur', 'cityId': null, 'area': '', 'pincode': '', 'latitude': 28.8, 'longitude': 79.0};
        h.resolve(Response(requestOptions: o, statusCode: 200, data: data));
      }));
  });

  Future<void> show(WidgetTester tester) => tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: ListView(children: [
            PlaceField(controller: address, pick: pick, whole: true, city: city, area: area, decoration: const InputDecoration(labelText: 'Address')),
            PlaceField(controller: area, pick: pick, city: city, decoration: const InputDecoration(labelText: 'Area')),
            TextField(controller: city, decoration: const InputDecoration(labelText: 'City')),
          ]),
        ),
      ));

  Future<void> type(WidgetTester tester, String label, String text) async {
    await tester.enterText(find.widgetWithText(TextField, label), text);
    await tester.pump(const Duration(milliseconds: 350));
    await tester.pumpAndSettle();
  }

  testWidgets('a choice fills the address, area, city and map point', (tester) async {
    await show(tester);
    await type(tester, 'Address', 'su');
    expect(asked, isEmpty, reason: 'two letters are not searched');
    await tester.enterText(find.widgetWithText(TextField, 'Address'), 'super');
    await tester.pump(const Duration(milliseconds: 100));
    await type(tester, 'Address', 'supertech');
    expect(asked, [{'q': 'supertech', 'city': ''}], reason: 'one search after the typing stops');
    expect(find.text('Google Maps'), findsOneWidget);

    // Moving the cursor is not typing: Google is not asked again.
    address.selection = const TextSelection.collapsed(offset: 2);
    await tester.pump(const Duration(milliseconds: 350));
    expect(asked.length, 1);

    await tester.tap(find.text('Supertech Capetown'));
    await tester.pumpAndSettle();
    expect(address.text, 'Supertech Capetown, Sector 74, Noida, Uttar Pradesh 201301');
    expect((area.text, city.text, pick.point), ('Sector 74', 'Noida', '28.57,77.39'));
    expect(find.text('Google Maps'), findsNothing);
    expect(asked.length, 2, reason: 'the search and the chosen place; the boxes it filled search nothing');

    // The flat number goes in front: the point stays and nothing is searched.
    await type(tester, 'Address', 'Flat 302, ${address.text}');
    expect(pick.point, '28.57,77.39');
    expect(asked.length, 2);
  });

  testWidgets('other words drop the map point', (tester) async {
    await show(tester);
    await type(tester, 'Address', 'supertech');
    await tester.tap(find.text('Supertech Capetown'));
    await tester.pumpAndSettle();
    await type(tester, 'City', 'Ghaziabad');
    expect(pick.point, isNull);

    await type(tester, 'Address', 'rampur');
    expect(asked.last, {'q': 'rampur', 'city': 'Ghaziabad'}, reason: 'a city typed by hand limits the search');
    await tester.tap(find.text('Rampur'));
    await tester.pumpAndSettle();
    expect((area.text, city.text, pick.point), ('', 'Rampur', '28.8,79.0'), reason: 'the old area does not stay behind');
  });

  testWidgets('the whole list shows above the keyboard', (tester) async {
    tester.view.physicalSize = const Size(360, 760);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: ListView(children: [
          const SizedBox(height: 500),
          PlaceField(controller: address, pick: pick, whole: true, decoration: const InputDecoration(labelText: 'Address')),
          const SizedBox(height: 500),
        ]),
      ),
    ));
    await tester.showKeyboard(find.byType(TextField));
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pumpAndSettle();
    await type(tester, 'Address', 'supertech');
    expect(tester.getBottomLeft(find.text('Google Maps')).dy, lessThan(760 - 300));
    expect(tester.getTopLeft(find.byType(TextField)).dy, greaterThanOrEqualTo(0));
  });

  testWidgets('without suggestions the box is plain text', (tester) async {
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.reject(DioException(requestOptions: o))));
    await show(tester);
    await type(tester, 'Address', 'House 5, Main Road');
    expect((address.text, pick.point), ('House 5, Main Road', null));
  });

  test('a choice carried from the screen before', () {
    city.text = 'Noida';
    area.text = 'Sector 62';
    final carried = PlacePick.carried('28.6,77.3', [area, city]);
    expect(carried.point, '28.6,77.3');
    area.text = 'Sector 18';
    expect(carried.point, isNull);
    expect(PlacePick.carried(null, [area, city]).point, isNull);
  });
}
