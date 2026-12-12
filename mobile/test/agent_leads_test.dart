import 'dart:io';
import 'dart:ui' as ui;

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/prospects/agent_prospects_screen.dart';
import 'package:bayaestate_app/features/agent/self_listing/agent_self_listing_screen.dart';

/// Leads & Invites board and Self Property screen: render with sample server data at phone and tablet widths, with
/// enlarged text, and fail on any overflow. Set SHOT_DIR to also save PNGs of the phone renders.
final _now = DateTime.now();
final _fake = <String, Object>{
  '/api/agent/prospects': {
    'prospects': [
      {'id': 'p1', 'kind': 'CP_JOINING', 'name': 'Rohit Sharma', 'phone': '+916000000011', 'status': 'ACTIVE', 'stopReason': null, 'createdAt': _now.toIso8601String(), 'sent': 1, 'total': 4, 'nextAt': _now.add(const Duration(days: 2)).toIso8601String()},
      {'id': 'p2', 'kind': 'CP_JOINING', 'name': 'Priya Verma with a much longer full name', 'phone': '+916000000012', 'status': 'JOINED', 'stopReason': 'AUTO_MATCH', 'createdAt': _now.toIso8601String(), 'sent': 2, 'total': 4, 'nextAt': null},
      {'id': 'p3', 'kind': 'CP_JOINING', 'name': 'Amit Gupta', 'phone': '+916000000013', 'status': 'JOINED', 'stopReason': 'MANUAL', 'createdAt': _now.toIso8601String(), 'sent': 1, 'total': 4, 'nextAt': null},
    ],
  },
  '/api/agent/self-listings': {
    'plans': [
      {'id': 'BASIC', 'name': 'Basic', 'price': 299, 'days': 30, 'note': 'Live for 1 month'},
      {'id': 'GOLD', 'name': 'Gold', 'price': 499, 'days': 90, 'note': 'Live for 3 months'},
    ],
    'listings': [
      {'id': 'l1', 'slug': 's1', 'title': '3 BHK flat in Sector 62 with park view', 'listingType': 'SALE', 'propertyType': 'APARTMENT', 'price': 7500000, 'listingPlan': 'GOLD', 'listingFee': 499, 'paid': false, 'expired': false, 'liveUntil': null, 'city': 'Noida', 'locality': 'Sector 62', 'imageUrl': null},
      {'id': 'l2', 'slug': 's2', 'title': 'Shop for rent on main road', 'listingType': 'RENT', 'propertyType': 'SHOP', 'price': 25000, 'listingPlan': 'BASIC', 'listingFee': 299, 'paid': true, 'expired': false, 'liveUntil': _now.add(const Duration(days: 30)).toIso8601String(), 'city': 'Noida', 'locality': 'Sector 18', 'imageUrl': null},
    ],
  },
};

void main() {
  setUpAll(() async {
    GoogleFonts.config.allowRuntimeFetching = false;
    final fonts = '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts';
    Future<ByteData> load(String f) async => ByteData.sublistView(await File('$fonts/$f').readAsBytes());
    final regular = await load('roboto-regular.ttf');
    final bold = await load('roboto-bold.ttf');
    for (final e in {'Inter_regular': regular, 'Inter_500': regular, 'Inter_600': bold, 'Inter_700': bold, 'Inter_800': bold, 'Inter_900': bold, 'Roboto': regular}.entries) {
      await (FontLoader(e.key)..addFont(Future.value(e.value))).load();
    }
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
        final body = _fake[o.path];
        h.resolve(Response(requestOptions: o, statusCode: body == null ? 404 : 200, data: body ?? {'error': 'nf'}));
      }));
  });

  final screens = <String, Widget Function()>{
    'prospects': () => const AgentProspectsScreen(),
    'self_listing': () => const AgentSelfListingScreen(),
  };
  const sizes = {'phone': Size(360, 740), 'tablet': Size(800, 1280)};

  for (final s in screens.entries) {
    for (final size in sizes.entries) {
      for (final scale in [1.07, 1.4]) {
        testWidgets('${s.key} @ ${size.key} x$scale', (tester) async {
          final errors = <FlutterErrorDetails>[];
          final prev = FlutterError.onError;
          FlutterError.onError = (d) { errors.add(d); prev?.call(d); };
          addTearDown(() => FlutterError.onError = prev);
          tester.view.physicalSize = size.value;
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.reset);
          final key = GlobalKey();
          await tester.pumpWidget(RepaintBoundary(
            key: key,
            child: MediaQuery(
              data: MediaQueryData(size: size.value, textScaler: TextScaler.linear(scale)),
              child: MaterialApp(theme: AppTheme.light, debugShowCheckedModeBanner: false, home: s.value()),
            ),
          ));
          await tester.pump(const Duration(milliseconds: 50));
          await tester.pump(const Duration(milliseconds: 50));
          expect(errors, isEmpty, reason: errors.map((e) => e.exceptionAsString()).join('\n'));
          if (s.key == 'prospects') {
            expect(find.text('Rohit Sharma'), findsOneWidget);
            expect(find.text('Mark Joined /\nStop Shoot'), findsOneWidget);
            expect(find.text('Joined (auto)'), findsOneWidget);
          } else {
            expect(find.text('Pay to go live'), findsOneWidget);
            expect(find.text('Live · View'), findsOneWidget);
          }
          final dir = Platform.environment['SHOT_DIR'];
          if (dir != null && size.key == 'phone' && scale == 1.07) {
            // google_fonts finishes its (test-only, failing) font fetches while the image is taken; the layout was checked above.
            FlutterError.onError = (_) {};
            await tester.runAsync(() async {
              final boundary = key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
              final img = await boundary.toImage();
              final png = await img.toByteData(format: ui.ImageByteFormat.png);
              await File('$dir/${s.key}.png').writeAsBytes(png!.buffer.asUint8List());
            });
          }
        });
      }
    }
  }
}
