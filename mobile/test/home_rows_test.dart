import 'package:cached_network_image/cached_network_image.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/consumer/home/home_screen.dart';
import 'package:bayaestate_app/features/consumer/home/property_type_strip.dart';
import 'package:bayaestate_app/models/public_listing.dart';

/// Home page: the property types drift from right to left, then the rentals, then the homes for sale.
void main() {
  Map<String, Object?> home(String id, String type, {bool verified = false}) => {
        'id': id, 'slug': id, 'title': 'Home $id', 'description': '', 'listingType': type, 'propertyType': 'APARTMENT', 'price': 25000,
        'images': [], 'city': 'Noida', 'locality': 'Sector 62', 'createdAt': '2026-01-01T00:00:00.000Z', 'agent': {'verifiedAt': verified ? '2026-01-01T00:00:00.000Z' : null},
      };

  final homes = [
    PublicListingSummary.fromJson({...home('a', 'RENT'), 'propertyType': 'INDEPENDENT_HOUSE', 'images': [{'id': 'i', 'url': '/uploads/house.webp'}]}),
    PublicListingSummary.fromJson({...home('b', 'SALE'), 'propertyType': 'INDEPENDENT_HOUSE'}),
  ];

  Future<void> strip(WidgetTester tester, {bool still = false, List<PublicListingSummary>? of, ValueChanged<String>? onPick}) async {
    tester.view.physicalSize = const Size(360, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.light,
      home: MediaQuery(
        data: MediaQueryData(size: const Size(360, 700), disableAnimations: still),
        child: Scaffold(body: ListView(children: [PropertyTypeStrip(homes: of ?? homes, onPick: onPick ?? (_) {}), const SizedBox(height: 3000)])),
      ),
    ));
  }

  /// Lets [seconds] pass frame by frame and says how far the House tile went to the left.
  Future<double> moved(WidgetTester tester, int seconds) async {
    double x() => tester.getTopLeft(find.text('House').first).dx;
    final before = x();
    for (var i = 0; i < seconds * 20; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    return before - x();
  }

  testWidgets('the types drift slowly from right to left; a finger stops them for a while', (tester) async {
    await strip(tester);
    await tester.pump(const Duration(milliseconds: 50));
    expect(await moved(tester, 2), closeTo(56, 6));

    final finger = await tester.startGesture(tester.getCenter(find.text('House').first));
    expect(await moved(tester, 2), closeTo(0, 3)); // the tile shrinks a little under the finger
    await finger.up();
    expect(await moved(tester, 1), closeTo(0, 3));
    await tester.pump(const Duration(seconds: 1));
    expect(await moved(tester, 2), greaterThan(30));
  });

  testWidgets('a tap opens that type; no motion when the phone asks for none', (tester) async {
    String? picked;
    await strip(tester, still: true, onPick: (t) => picked = t);
    expect(await moved(tester, 2), 0);
    await tester.tap(find.text('House'));
    expect(picked, 'INDEPENDENT_HOUSE');
  });

  testWidgets('types with a real photo come first; the others show their icon', (tester) async {
    await strip(tester, still: true);
    expect(tester.getTopLeft(find.text('House')).dx, lessThan(tester.getTopLeft(find.text('Apartment')).dx));
    expect(tester.widget<CachedNetworkImage>(find.byType(CachedNetworkImage)).imageUrl, endsWith('/uploads/house.webp'));
    expect(find.text('2 properties'), findsOneWidget);
    // Only the types without any home say so; and nobody does when the homes could not be loaded.
    expect(find.text('Coming soon').evaluate().length, find.byIcon(Icons.arrow_forward_rounded).evaluate().length - 1);
    await strip(tester, still: true, of: const []);
    expect(find.text('Coming soon'), findsNothing);
    expect(find.byIcon(Icons.apartment_rounded), findsOneWidget);
  });

  testWidgets('it does not run while it is scrolled off the screen', (tester) async {
    await strip(tester);
    await tester.pump(const Duration(milliseconds: 50));
    expect(tester.binding.hasScheduledFrame, isTrue);
    await tester.drag(find.byType(ListView).first, const Offset(0, -1500), warnIfMissed: false);
    await tester.pump(const Duration(seconds: 1));
    await tester.pump(const Duration(seconds: 1));
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('rentals come first, then homes for sale, and a filter works on both', (tester) async {
    tester.view.physicalSize = const Size(400, 6000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        final type = o.queryParameters['listingType'] as String;
        h.resolve(Response(requestOptions: o, statusCode: 200, data: [home('$type-1', type, verified: type == 'RENT')]));
      }));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: const HomeScreen()));
    for (var i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    final tops = [
      for (final text in ['Property types', 'Properties for rent', 'Home RENT-1', 'Properties for sale', 'Home SALE-1', 'Scan partner QR'])
        tester.getTopLeft(find.text(text)).dy,
    ];
    expect(tops, [...tops]..sort());

    await tester.tap(find.text('Verified'));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Home RENT-1'), findsOneWidget);
    expect(find.text('Home SALE-1'), findsNothing);
    expect(find.text('Nothing here for this filter.'), findsOneWidget);
  });
}
