import 'package:bayaestate_app/core/widgets/property_code.dart';
import 'package:bayaestate_app/features/consumer/search/widgets/listing_card.dart';
import 'package:bayaestate_app/models/public_listing.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

PublicListingSummary home(Map<String, dynamic> place) => PublicListingSummary.fromJson(
    {'id': 'a', 'slug': 'a', 'title': 'Home', 'listingType': 'RENT', 'propertyType': 'APARTMENT', 'price': 9000, 'images': [], 'masterProperty': place});

void main() {
  testWidgets('a tap on the code copies it and does not open the property', (tester) async {
    var opened = 0;
    String? copied;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied = (call.arguments as Map)['text'] as String;
      return null;
    });
    Widget app(PublicListingSummary l) => MaterialApp(home: Scaffold(body: Center(child: SizedBox(width: 320, child: ListingCard(listing: l, photoTag: 't', onTap: () => opened++)))));

    await tester.pumpWidget(app(home({'city': 'Noida', 'masterId': 'PROP-NOI-2026-1001'})));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(PropertyCode));
    await tester.pump();
    expect(copied, 'PROP-NOI-2026-1001');
    expect(find.text('Property code PROP-NOI-2026-1001 copied'), findsOneWidget);
    expect(opened, 0);

    // A server that does not send the code yet, or a website property.
    await tester.pumpWidget(app(home({'city': 'Noida'})));
    await tester.pumpAndSettle();
    expect(find.byType(PropertyCode), findsNothing);
  });
}
