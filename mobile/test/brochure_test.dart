import 'dart:ui' as ui;

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/brochures/agent_brochures_screen.dart';
import 'package:bayaestate_app/features/agent/brochures/brochure_poster.dart';
import 'package:bayaestate_app/services/agent_work_service.dart';

/// The brochure opens inside the app (never the browser, where the partner is not signed in).
Map<String, Object?> _poster({List<String> images = const [], String? exterior, bool long = false}) => {
      'top': ['Better Home', 'Brighter Future'], 'side': ['Spacious', 'Comfortable', 'Secure'], 'end': 'A Perfect Home For You',
      'headline': long ? ['Independent', 'Builder House'] : ['2 BHK'], 'underline': long ? 'Semi Furnished Independent House' : 'Furnished Flat', 'offer': 'On rent',
      'suitsFor': long ? 'Working professionals only' : null, 'near': long ? 'Near The Great India Place Mall & Noida Sector 18 Metro / Railway' : 'Noida',
      'locality': long ? ['Sector 137 Expressway', 'Greater Noida West'] : ['Sector 62'],
      'boxes': [{'label': 'RENT / MONTH', 'value': long ? '₹12,50,00,000' : '₹22,000'}, {'label': 'DEPOSIT', 'value': '₹44,000'}],
      'tiles': [for (var i = 0; i < (long ? 8 : 4); i++) {'top': i.isEven ? '1,050 sq ft' : '', 'name': long ? 'Swimming pool and garden $i' : 'Lift $i'}],
      'images': images, 'exterior': exterior, 'phone': '9000000001', 'partner': 'Asha Verma (AGT-NOI-1000)', 'footer': 'PROP-NOI-2026-1001 · Noida · www.pronesto.in',
    };

void main() {
  late final ui.Image image;
  setUpAll(() async => image = await createTestImage(width: 4, height: 4));

  for (final long in [false, true]) {
    testWidgets('the poster fits its sheet, ${long ? 'long' : 'short'} words', (tester) async {
      tester.view.physicalSize = const Size(900, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(home: Center(child: BrochurePoster(BrochurePosterData(_poster(long: long))))));
      expect(find.text('9000000001'), findsOneWidget);
      expect(find.text('AVAILABLE'), findsOneWidget);
      while (true) {
        final e = tester.takeException();
        if (e == null) break;
        expect(e, isA<NetworkImageLoadException>()); // no photos in a test; a layout error would fail here
      }
    });
  }

  testWidgets('make a brochure: it opens in the app; a missing photo can be tried again', (tester) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    const photo = 'http://fake/a.png'; // every request for a photo fails in a test
    final brochure = {'id': 'b1', 'title': '2 BHK in Sector 62', 'createdAt': '2026-12-30T08:00:00.000Z', 'url': 'http://x/brochure/b1?k=1', 'poster': _poster(images: [photo], exterior: photo)};
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.resolve(Response(
            requestOptions: o, statusCode: 200,
            data: o.method == 'POST' ? {...brochure, 'reused': true} : {'credits': 9, 'packPrice': 100, 'packCredits': 10, 'brochures': [brochure]},
          ))));

    Future<void> settle() async {
      for (var i = 0; i < 40; i++) {
        await tester.pump(const Duration(milliseconds: 300)); // past the wait for the poster's fonts
      }
    }

    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: const AgentBrochuresScreen()));
    await settle();
    await tester.enterText(find.byType(TextField), 'PROP-NOI-2026-1001');
    await tester.tap(find.text('Make brochure (1 credit)'));
    await settle();
    expect(find.textContaining('The photos could not be loaded'), findsOneWidget);
    expect(find.byType(BrochurePoster), findsNothing);

    imageCache.putIfAbsent(const NetworkImage(photo), () => OneFrameImageStreamCompleter(Future.value(ImageInfo(image: image))));
    await tester.tap(find.text('Try again'));
    await settle();
    expect(find.byType(BrochurePoster), findsOneWidget);
    expect(find.text('Save to phone'), findsOneWidget);
    expect(find.textContaining('no credit was used'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
