import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/features/agent/qr/agent_my_qr_screen.dart';

/// My Shop QR Code: "WhatsApp" opens WhatsApp with the shop link, only "Copy Link" copies.
void main() {
  setUpAll(() async {
    // Real fonts for realistic text widths (see layout_test.dart).
    final fonts = '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts';
    final roboto = ByteData.sublistView(await File('$fonts/roboto-bold.ttf').readAsBytes());
    for (final w in ['regular', '500', '600', '700', '800']) {
      await (FontLoader('PlusJakartaSans_$w')..addFont(Future.value(roboto))).load();
    }
  });

  testWidgets('WhatsApp opens WhatsApp and Copy Link copies', (tester) async {
    tester.view.physicalSize = const Size(360, 2400);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final opened = <String>[];
    final copied = <String>[];
    var installed = true;
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/url_launcher'), (call) async {
      if (call.method == 'launch') opened.add((call.arguments as Map)['url'] as String);
      return installed;
    });
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied.add((call.arguments as Map)['text'] as String);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(SystemChannels.platform, null));
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://fake'))
      ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) => h.resolve(Response(requestOptions: o, statusCode: 200, data: <String, dynamic>{
        'id': 'a1', 'agentCode': 'PRO-1', 'shopName': 'Shop & Co', 'city': 'Noida', 'status': 'APPROVED', 'primeStatus': true,
        'walletBalance': 0, 'ratingAvg': 0, 'documents': [], 'investors': [],
      }))));
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light, home: const AgentMyQrScreen()));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(seconds: 1));

    await tester.tap(find.text('WhatsApp'));
    await tester.pump();
    final uri = Uri.parse(opened.single);
    expect(uri.host, 'wa.me');
    expect(uri.queryParameters['text'], allOf(contains('Shop & Co'), contains('/shop/PRO-1'), isNot(contains('Contact:'))));
    expect(copied, isEmpty);

    await tester.tap(find.text('Copy Link'));
    await tester.pump();
    expect(copied.single, endsWith('/shop/PRO-1'));
    expect(opened, hasLength(1));

    // No WhatsApp and no browser: the message is copied, and the user is told.
    installed = false;
    await tester.tap(find.text('WhatsApp'));
    await tester.pump();
    expect(copied.last, contains('/shop/PRO-1'));
  });
}
