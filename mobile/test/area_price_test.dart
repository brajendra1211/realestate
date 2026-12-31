import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/widgets/area_converter.dart';
import 'package:bayaestate_app/features/consumer/calculators/property_calculators_card.dart';

/// The home screen's calculators: a price next to every converted area, and the land price in the building cost.
void main() {
  Future<void> show(WidgetTester tester, Widget child) async {
    tester.view.physicalSize = const Size(360, 3000);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: Scaffold(body: SingleChildScrollView(child: child))));
  }

  testWidgets('500 gaj at ₹25,000 a gaj', (tester) async {
    await show(tester, const PropertyCalculatorsCard());
    await tester.tap(find.text('Value'));
    await tester.pumpAndSettle();
    expect(find.text('Property Value Calculator'), findsOneWidget);
    expect(find.text('₹2,778 per sq ft'), findsOneWidget);
    expect(find.text('₹25,000 per gaj'), findsOneWidget);
    expect(find.text('₹12,10,00,000 per acre'), findsOneWidget);
    expect(find.text('₹7,56,25,000 per bigha (UP/MP)'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the land price is added to the construction cost', (tester) async {
    await show(tester, const PropertyCalculatorsCard());
    await tester.tap(find.text('Carpet'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Compare RERA Carpet vs Super Built-Up Area'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Land and Building Construction Cost').last);
    await tester.pumpAndSettle();
    expect(find.text('₹22,20,000'), findsNWidgets(2)); // 1,200 sq ft × ₹1,850: the total and the construction line
    await tester.enterText(find.widgetWithText(TextField, 'Land price (optional)'), '5000000');
    await tester.pumpAndSettle();
    expect(find.text('₹72,20,000'), findsOneWidget);
    expect(find.text('₹50,00,000'), findsOneWidget);
    expect(find.text('₹14,43,000'), findsOneWidget); // civil work stays 65% of the construction alone
    expect(tester.takeException(), isNull);
  });

  testWidgets('no price without a rate, paise kept for a cheap one', (tester) async {
    await show(tester, AreaConverter(initialValue: '500', onChanged: (_, _, _) {}));
    expect(find.textContaining('₹'), findsNothing);
    await show(tester, AreaConverter(initialValue: '500', pricePerSqft: 0.5, onChanged: (_, _, _) {}));
    expect(find.text('₹0.5 per sq ft'), findsOneWidget);
  });
}
