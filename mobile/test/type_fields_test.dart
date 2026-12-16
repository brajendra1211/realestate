import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/utils/property_type_spec.dart';
import 'package:bayaestate_app/core/widgets/type_specific_fields.dart';

/// The listing form asks only what the chosen property type needs.
void main() {
  setUpAll(() async {
    // Real fonts for realistic text widths (see layout_test.dart).
    final fonts = '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts';
    Future<ByteData> load(String f) async => ByteData.sublistView(await File('$fonts/$f').readAsBytes());
    final regular = await load('roboto-regular.ttf');
    final medium = await load('roboto-medium.ttf');
    final bold = await load('roboto-bold.ttf');
    for (final e in {'Inter_regular': regular, 'Inter_500': medium, 'Inter_600': medium, 'Inter_700': bold, 'Inter_800': bold}.entries) {
      await (FontLoader(e.key)..addFont(Future.value(e.value))).load();
    }
  });

  group('payload', () {
    test('a flat sends bedrooms, floor and society but nothing for other types', () {
      final v = TypeFieldsValues(type: 'APARTMENT')
        ..set('bedrooms', '3')
        ..set('areaSqft', '1450')
        ..set('floorNumber', '7')
        ..set('societyName', 'Godrej Woods')
        ..set('pgGender', 'FEMALE')
        ..set('td_balconies', '2')
        ..set('td_liftAvailable', 'on')
        ..set('td_plotLengthFt', '60');
      final p = v.toPayload();
      expect(p['bedrooms'], 3);
      expect(p['floorNumber'], 7);
      expect(p['societyName'], 'Godrej Woods');
      expect(p.containsKey('pgGender'), isFalse);
      expect(p['typeDetails'], {'balconies': '2', 'liftAvailable': true});
    });

    test('a PG has no bedrooms or area but asks for gender, sharing and meals', () {
      final v = TypeFieldsValues(type: 'PG')
        ..set('bedrooms', '2')
        ..set('areaSqft', '500')
        ..set('foodIncluded', 'on')
        ..set('td_wifi', 'on')
        ..set('td_roomType', 'AC');
      final p = v.toPayload();
      expect(p.containsKey('bedrooms'), isFalse);
      expect(p.containsKey('areaSqft'), isFalse);
      expect(p['foodIncluded'], isTrue);
      expect(p['typeDetails'], {'wifi': true, 'roomType': 'AC'});
    });

    test('a plot sends its dimensions and no rooms, floors or furnishing', () {
      final v = TypeFieldsValues(type: 'PLOT')
        ..set('areaSqft', '2400')
        ..set('bedrooms', '3')
        ..set('furnishing', 'FURNISHED')
        ..set('td_transactionType', 'SALE')
        ..set('td_boundaryWall', 'on')
        ..set('td_clearHeightFt', '20');
      final p = v.toPayload();
      expect(p['areaSqft'], 2400);
      expect(p.containsKey('bedrooms'), isFalse);
      expect(p.containsKey('furnishing'), isFalse);
      expect(p['typeDetails'], {'transactionType': 'SALE', 'boundaryWall': true});
    });

    test('commercial follows its sub-type: a warehouse gets its shutters, an office gets seats', () {
      final w = TypeFieldsValues(type: 'COMMERCIAL')
        ..set('commercialSubtype', 'WAREHOUSE')
        ..set('td_rollingShutter', 'on')
        ..set('td_seats', '20');
      expect(w.toPayload()['typeDetails'], {'rollingShutter': true});
      final o = TypeFieldsValues(type: 'COMMERCIAL')..set('td_seats', '20')..set('td_rollingShutter', 'on');
      expect(o.toPayload()['typeDetails'], {'seats': 20});
    });

    test('a business setup sends its name, type, status and income', () {
      final v = TypeFieldsValues(type: 'BUSINESS_SETUP')
        ..set('societyName', 'Sunrise Inn')
        ..set('areaSqft', '9000')
        ..set('bedrooms', '3')
        ..set('td_businessType', 'Hotel')
        ..set('td_operationalStatus', 'RUNNING')
        ..set('td_monthlyIncome', '250000');
      final p = v.toPayload();
      expect(p['societyName'], 'Sunrise Inn');
      expect(p['areaSqft'], 9000);
      expect(p.containsKey('bedrooms'), isFalse);
      expect(p['typeDetails'], {'businessType': 'Hotel', 'operationalStatus': 'RUNNING', 'monthlyIncome': 250000});
    });

    test('changing the type starts from a clean slate', () {
      final v = TypeFieldsValues(type: 'APARTMENT')..set('bedrooms', '3');
      v.setType('PLOT');
      expect(v.get('bedrooms'), isNull);
    });
  });

  group('form', () {
    for (final type in ['APARTMENT', 'BUILDER_FLOOR', 'PENTHOUSE', 'DUPLEX', 'VILLA', 'FARM_HOUSE', 'INDEPENDENT_HOUSE', 'PG', 'PLOT', 'LAND', 'COMMERCIAL_PLOT', 'COMMERCIAL', 'OFFICE', 'SHOP', 'CAFE_RESTAURANT', 'WAREHOUSE', 'BUSINESS_SETUP']) {
      testWidgets('$type renders without overflow on a 360 px phone and shows only its own fields', (tester) async {
        tester.view.physicalSize = const Size(360, 800);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        final values = TypeFieldsValues(type: type);
        await tester.pumpWidget(MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(body: SingleChildScrollView(padding: const EdgeInsets.all(16), child: TypeSpecificFields(values: values))),
        ));
        expect(tester.takeException(), isNull);
        final bedrooms = find.text('Bedrooms (BHK) *');
        if (const ['APARTMENT', 'BUILDER_FLOOR', 'PENTHOUSE', 'DUPLEX', 'VILLA', 'FARM_HOUSE', 'INDEPENDENT_HOUSE'].contains(type)) {
          expect(bedrooms, findsOneWidget);
        } else {
          expect(bedrooms, findsNothing, reason: '$type must not ask for bedrooms');
        }
      });
    }
  });
}
