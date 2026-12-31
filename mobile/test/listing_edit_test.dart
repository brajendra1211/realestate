import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/utils/property_type_spec.dart';
import 'package:bayaestate_app/core/widgets/property_address_fields.dart';
import 'package:bayaestate_app/features/agent/listings/agent_listings_screen.dart';
import 'package:bayaestate_app/features/owner/owner_details_screen.dart';

/// A partner who changes a property finds everything filled in, and saving without a change sends the same details back.
Map<String, dynamic> _listing({bool owner = true, bool canEdit = true}) => {
      'id': 'l1', 'slug': 'flat', 'title': '2 BHK in Sector 62', 'description': 'Park view', 'listingType': 'RENT', 'propertyType': 'APARTMENT', 'price': 25000,
      'approvalStatus': 'APPROVED', 'source': 'AGENT', 'exactAddress': 'Flat 12, Tower B', 'bedrooms': 2, 'bathrooms': 2, 'areaSqft': 1100, 'furnishing': 'SEMI_FURNISHED',
      'societyName': 'ATS Greens', 'bachelorFriendly': false, 'foodIncluded': false, 'typeDetails': {'pinCode': '201301'}, 'amenities': 'Lift, Gym', 'videoUrl': 'https://a\nhttps://b',
      'images': [{'id': 'b', 'url': '/b.jpg', 'order': 1, 'category': 'OTHER'}, {'id': 'a', 'url': '/a.jpg', 'order': 0, 'category': 'KITCHEN'}],
      'masterProperty': {'masterId': 'PROP-NOI-2026-1', 'city': 'Noida', 'locality': 'Sector 62'},
      'listingRequest': owner ? {'ownerName': 'Ravi', 'ownerPhone': '9000000123', 'status': 'SUBMITTED', 'amount': 249, 'paidAt': 'x'} : null,
      'canEdit': canEdit, 'ownerMessage': owner ? 'Hello Ravi' : null,
    };

void main() {
  final sent = <RequestOptions>[];
  setUp(sent.clear);

  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
  }

  Future<void> show(WidgetTester tester, Widget screen, {Size size = const Size(360, 5000), Object? listings}) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    // There are no photos to load here.
    final report = FlutterError.onError;
    FlutterError.onError = (d) => d.library == 'image resource service' ? null : report?.call(d);
    addTearDown(() => FlutterError.onError = report);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        sent.add(o);
        h.resolve(Response(requestOptions: o, statusCode: 200, data: jsonDecode(jsonEncode(o.method == 'GET' ? listings ?? {} : {'ok': true}))));
      }));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: screen));
    await settle(tester);
  }

  test('every property type opens with exactly what it saved', () {
    for (final type in typeSpecs.keys) {
      final first = TypeFieldsValues()..setType(type);
      for (final f in first.spec.fields) {
        first.set(f, switch (f) { 'commercialSubtype' => 'SHOP', 'foodIncluded' => 'on', 'bachelorFriendly' => 'off', _ => '3' });
      }
      for (final e in first.spec.extras) {
        first.set('td_${e.key}', e.kind == ExtraKind.boolean ? 'on' : e.options.isEmpty ? '7' : e.options.first.value);
      }
      final again = TypeFieldsValues()..setType(type)..fill(first.toPayload());
      expect(again.toPayload(), first.toPayload(), reason: type);
    }
  });

  test('a saved address is not joined with its area again, a newly chosen place is', () {
    final a = PropertyAddress(locality: 'Sector 62', city: 'Noida', saved: 'Flat 12, Tower B');
    expect(a.full, 'Flat 12, Tower B');
    a.location.text = 'Sector 50, Noida';
    expect(a.full, 'Flat 12, Tower B, Sector 50, Noida');
    a.dispose();
  });

  testWidgets('My listings: details have Edit, Call and WhatsApp; the form is filled in and keeps what it does not show', (tester) async {
    await show(tester, const AgentListingsScreen(), size: const Size(360, 740), listings: [_listing()]);
    await tester.tap(find.text('2 BHK in Sector 62'));
    await settle(tester);
    expect(find.text('Call').hitTestable(), findsOneWidget);
    expect(find.text('WhatsApp').hitTestable(), findsOneWidget);
    tester.view.physicalSize = const Size(360, 5000);
    await settle(tester);
    await tester.tap(find.text('Edit details'));
    await settle(tester);
    for (final text in ['2 BHK in Sector 62', 'Park view', 'Flat 12, Tower B', '25000', 'ATS Greens', '1100', '201301', '2 BHK', 'Kitchen']) {
      expect(find.text(text), findsWidgets, reason: text);
    }
    await tester.enterText(find.widgetWithText(TextFormField, '25000'), '27000');
    await tester.tap(find.text('Save changes'));
    await settle(tester);
    final patch = sent.singleWhere((o) => o.method == 'PATCH');
    final data = patch.data as Map;
    expect(patch.path, '/api/agent/listings/l1');
    expect([data['title'], data['price'], data['exactAddress'], data['bedrooms']], ['2 BHK in Sector 62', 27000, 'Flat 12, Tower B', 2]);
    expect([data['images'], data['imageTags']], [['/a.jpg', '/b.jpg'], {'/a.jpg': 'KITCHEN'}]);
    expect([data['amenities'], data['videoUrl'], (data['typeDetails'] as Map)['pinCode']], ['Lift, Gym', 'https://a\nhttps://b', '201301']);
    expect(find.text('Changes saved.'), findsOneWidget);
  });

  testWidgets('one or more live properties go out in one link', (tester) async {
    Map<String, dynamic> share(String key) => {'key': key, 'line': 'Home $key - ₹25,000/month, Noida', 'base': 'http://fake/shop/CP-1?for=all&only='};
    final all = [
      {..._listing(), 'share': share('aaaaaaaa')},
      {..._listing(), 'id': 'l2', 'title': 'Second home', 'share': share('bbbbbbbb')},
      {..._listing(), 'id': 'l3', 'title': 'Booked home', 'share': null},
    ];
    String? copied;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied = (call.arguments as Map)['text'] as String;
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    await show(tester, const AgentListingsScreen(), size: const Size(320, 1400), listings: all);
    await tester.tap(find.byTooltip('Share properties'));
    await settle(tester);
    await tester.tap(find.text('Booked home'));
    await settle(tester);
    expect(find.textContaining('not booked can be shared'), findsOneWidget);
    for (final title in ['2 BHK in Sector 62', 'Second home']) {
      await tester.tap(find.text(title));
      await settle(tester);
    }
    expect(find.text('2 selected'), findsOneWidget);
    await tester.tap(find.text('Copy link'));
    await settle(tester);
    expect(copied, 'http://fake/shop/CP-1?for=all&only=aaaaaaaa,bbbbbbbb');
    // A second tap takes it out again.
    await tester.tap(find.text('Second home'));
    await settle(tester);
    expect(find.text('1 selected'), findsOneWidget);
    await tester.tap(find.byTooltip('Stop sharing'));
    await settle(tester);
    expect(find.text('Copy link'), findsNothing);

    final many = shareListings([for (var i = 0; i < 12; i++) share('k$i')]).text;
    expect(many, allOf(contains('10. Home k9'), isNot(contains('Home k10')), contains('and 2 more'), endsWith('k10,k11')));
  });

  testWidgets('without an owner there is nobody to call; a booked one cannot be changed', (tester) async {
    await show(tester, const AgentListingsScreen(), size: const Size(360, 740), listings: [_listing(owner: false, canEdit: false)]);
    await tester.tap(find.text('2 BHK in Sector 62'));
    await settle(tester);
    expect(find.text('Park view', skipOffstage: false), findsWidgets);
    expect(find.text('Edit details'), findsNothing);
    expect(find.text('Call'), findsNothing);
  });

  testWidgets('an owner request opens with what the partner saved, at its own place', (tester) async {
    await show(tester, const OwnerDetailsScreen(
      token: 't', requestId: 'r1', asAgent: true, owner: {'city': 'Noida', 'locality': 'Sector 62', 'price': '1'},
      saved: {'title': 'My flat', 'description': 'Nice', 'propertyType': 'BUILDER_FLOOR', 'price': 18000, 'bedrooms': 3, 'areaSqft': 900, 'exactAddress': 'H 5, Sector 62', 'latitude': 28.61, 'longitude': 77.36, 'images': ['/a.jpg'], 'imageTags': {'/a.jpg': 'BEDROOM'}},
    ));
    expect(find.text('Edit property details'), findsOneWidget);
    for (final text in ['My flat', 'Nice', '18000', '3 BHK', 'H 5, Sector 62', 'Sector 62, Noida', 'Bedroom']) {
      expect(find.text(text), findsWidgets, reason: text);
    }
    await tester.tap(find.text('Save details'));
    await settle(tester);
    final form = (sent.singleWhere((o) => o.method == 'POST').data as Map)['form'] as Map;
    expect([form['propertyType'], form['price'], form['latitude'], form['longitude'], form['exactAddress'], form['locality']], ['BUILDER_FLOOR', 18000, 28.61, 77.36, 'H 5, Sector 62', 'Sector 62']);
  });
}
