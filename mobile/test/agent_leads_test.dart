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
import 'package:bayaestate_app/features/agent/buyer_leads/agent_buyer_leads_screen.dart';
import 'package:bayaestate_app/features/agent/find/agent_find_screen.dart';
import 'package:bayaestate_app/features/agent/requirements/requirement_board_screen.dart';
import 'package:bayaestate_app/features/agent/prospects/agent_prospects_screen.dart';
import 'package:bayaestate_app/features/agent/self_listing/agent_self_listing_screen.dart';

/// Leads & Invites board, Self Property and Buyer leads screens: render with sample server data at phone and tablet widths, with
/// enlarged text, and fail on any overflow. Set SHOT_DIR to also save PNGs of the phone renders.
final _now = DateTime.now();
final _fake = <String, Object>{
  '/api/agent/buyer-leads': {
    'shopLink': 'https://example.com/shop/AGT-1',
    'waiting': [
      {'id': 'w1', 'title': '3 BHK with park view', 'summary': 's', 'where': 'Sector 150, Noida', 'price': 9800000, 'kind': '3 BHK apartment for sale', 'listedByLabel': 'Your own listing', 'distanceKm': 4.2, 'primary': true, 'requesterRole': 'OWNER', 'createdAt': _now.toIso8601String()},
    ],
    'opened': [
      {'slug': 'o1', 'title': '4 BHK independent house with a long title that wraps to a second line', 'where': 'Sector 27, Sonipat', 'price': 21000000, 'rent': false},
    ],
    'accepted': [
      {
        'id': 'a1', 'buyerName': 'Priya Verma with a much longer full name', 'buyerPhone': '9000000004', 'buyerWhatsapp': '9000000099', 'fromOwner': false,
        'propertyTitle': 'Furnished 2 BHK near metro with a long title that wraps', 'propertyWhere': 'Sector 62, Noida', 'propertyKind': '2 BHK Flat for rent · 1,100 sq ft', 'propertyPrice': 28000, 'propertyRent': true,
        'propertyPhoto': null, 'propertySlug': 'p1', 'listedByLabel': 'Listed by channel partner Sharma Properties',
        'rows': [['Asked on', '28 Dec 2026, 12:45 am'], ['Rang the buzzer', '3 times'], ['Payment', 'Paid. Can open every property in full']],
        'needs': [['Looking for', '3 BHK Flat to buy'], ['Budget', '₹80 Lac to ₹1 Cr'], ['Other needs', 'Near a school, east facing, two car parkings and a lift']],
      },
      // What a server that is not updated yet sends.
      {'id': 'a2', 'interestId': 'i2', 'buyerName': 'Amit Gupta', 'buyerPhone': '9000000005', 'propertyTitle': 'Shop on main road', 'propertyWhere': 'Sector 18, Noida', 'listedByLabel': 'Your own listing', 'acceptedAt': _now.toIso8601String()},
    ],
  },
  '/api/agent/prospects': {
    'prospects': [
      {'id': 'p1', 'kind': 'CP_JOINING', 'name': 'Rohit Sharma', 'phone': '+916000000011', 'status': 'ACTIVE', 'createdAt': _now.toIso8601String(), 'statusInfo': {'label': 'Contacted', 'tone': 'wait', 'reason': 'Our team contacted them on 28 Dec 2026. Note from our team: Will send documents on Monday.'}},
      {'id': 'p2', 'kind': 'CP_JOINING', 'name': 'Priya Verma with a much longer full name', 'phone': '+916000000012', 'status': 'JOINED', 'createdAt': _now.toIso8601String(), 'statusInfo': {'label': 'Joined', 'tone': 'ok', 'reason': 'They became a Channel Partner with this number on 28 Dec 2026.'}},
      {'id': 'p4', 'kind': 'CP_JOINING', 'name': 'Suresh Kumar', 'phone': '+916000000014', 'status': 'ACTIVE', 'createdAt': _now.toIso8601String(), 'invite': 'Namaste', 'statusInfo': {'label': 'Call them', 'tone': 'wait', 'reason': 'They called our office to join, from Sector 62, Noida. Talk to them and register them with your link; you get the referral commission.'}},
      // What a server that is not updated yet sends.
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
      {'id': 'l3', 'slug': 's3', 'title': 'Office floor near the metro', 'listingType': 'RENT', 'propertyType': 'OFFICE', 'price': 90000, 'listingPlan': 'BASIC', 'listingFee': 249, 'paid': true, 'expired': false, 'due': null, 'liveUntil': null, 'city': 'Noida', 'locality': 'Sector 62', 'imageUrl': null, 'statusInfo': {'label': 'Rejected', 'tone': 'bad', 'reason': 'Our team did not approve it, so buyers cannot see it. Reason: Photos do not match the address.'}},
    ],
  },
  '/api/agent/requirement-board': {
    'items': [{'id': 'r1', 'title': '3 BHK Flat to buy', 'where': 'Supertech Capetown, Sector 74, Noida', 'rows': [['Budget', '₹80 Lac - ₹1 Cr'], ['Size wanted', '1200 sq ft'], ['Buying for', 'Self use'], ['Wants to buy', 'Within 1 month'], ['Home loan', 'Yes'], ['Best time to call', 'Evening'], ['Other needs', 'East facing, near a school']], 'createdAt': '2026-12-30T08:00:00.000Z', 'distanceKm': 4.2, 'highPriority': true}],
    'taken': [{'id': 't1', 'title': '3 BHK Flat to buy', 'where': 'Supertech Capetown, Sector 74, Noida', 'rows': [['Budget', '₹80 Lac - ₹1 Cr'], ['Size wanted', '1200 sq ft'], ['Buying for', 'Self use'], ['Wants to buy', 'Within 1 month'], ['Home loan', 'Yes'], ['Best time to call', 'Evening'], ['Other needs', 'East facing, near a school']], 'takenAt': '2026-12-30T08:00:00.000Z', 'clientName': 'Ravi Kumar', 'clientPhone': '9000000188'}],
  },
  '/api/agent/property-search': {
    'credits': 7, 'packPrice': 100, 'packCredits': 10,
    'items': [
      {'id': '1', 'slug': 's1', 'title': '3 BHK with park view near the metro station', 'price': 9500000, 'rent': false, 'kind': '3 BHK Flat', 'where': 'Sector 74, Noida', 'propertyCode': 'PROP-NOI-2026-1001', 'partner': {'name': 'Suresh Verma', 'code': 'PRO-NOI-0007', 'phone': '9000000166', 'shop': 'Sector 62 Homes'}, 'address': 'Flat 1203, Tower B, Supertech Capetown, Sector 74, Noida'},
      {'id': '2', 'slug': 's2', 'title': 'Office floor on the main road', 'price': 65000, 'rent': true, 'kind': 'Office Space', 'where': 'Sector 62, Noida', 'propertyCode': 'PROP-NOI-2026-1002'},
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
    'buyer_leads': () => const AgentBuyerLeadsScreen(),
    'board': () => const RequirementBoardScreen(),
    'find': () => const AgentFindScreen(),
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
            expect(find.text('Mark joined'), findsNWidgets(2)); // only the open ones
            expect(find.text('WhatsApp'), findsOneWidget); // only the one the office gave to this partner
            expect(find.text('Contacted'), findsOneWidget);
            expect(find.textContaining('Will send documents on Monday'), findsOneWidget);
          } else if (s.key == 'buyer_leads') {
            // The list builds as it scrolls: walk down it so every card is laid out and overflow-checked.
            Future<void> see(String text) => tester.scrollUntilVisible(find.text(text), 200, scrollable: find.byType(Scrollable).first);
            for (final text in ['Properties you opened (1)', 'The owner is ringing: 3 BHK with park view', '9000000004', 'WhatsApp 9000000099', '₹28,000/mo', 'Rang the buzzer', 'What this buyer needs', '₹80 Lac to ₹1 Cr', 'Amit Gupta', 'Shop on main road']) {
              await see(text);
            }
            expect(find.text('Liked another property'), findsNothing); // a buyer card has only Call and Message
            await tester.pump(const Duration(seconds: 1)); // the last cards finish lifting into place
            expect(errors, isEmpty, reason: errors.map((e) => e.exceptionAsString()).join('\n'));
          } else if (s.key == 'board' || s.key == 'find') {
            await tester.scrollUntilVisible(find.text(s.key == 'board' ? 'Take this client' : 'Open with 1 credit'), 200, scrollable: find.byType(Scrollable).first);
            await tester.pump(const Duration(seconds: 1));
            expect(errors, isEmpty, reason: errors.map((e) => e.exceptionAsString()).join('\n'));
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
