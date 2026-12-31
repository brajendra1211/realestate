import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../core/utils/media.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../services/agent_work_service.dart';

const _navy = Color(0xFF0A2150);
const _red = Color(0xFFE3141E);
const _yellow = Color(0xFFFFE51F);

TextStyle _m(double size, FontWeight w, Color color, [double height = 1.2]) =>
    GoogleFonts.montserrat(fontSize: size, fontWeight: w, color: color, height: height);
TextStyle _script(double size, double height) => GoogleFonts.kaushanScript(fontSize: size, color: Colors.white, height: height);

/// First match wins. Only icons of the released app; anything else gets the tick.
final _icons = [
  (RegExp('cctv|camera', caseSensitive: false), Icons.videocam_rounded),
  (RegExp('security|guard|gated|fire', caseSensitive: false), Icons.verified_user_rounded),
  (RegExp('park(?!ing)|garden|landscap|green', caseSensitive: false), Icons.landscape_rounded),
  (RegExp('club|hall', caseSensitive: false), Icons.apartment_rounded),
  (RegExp('power|backup|generator|electric', caseSensitive: false), Icons.bolt_rounded),
  (RegExp('bath|washroom|toilet', caseSensitive: false), Icons.bathtub_outlined),
  (RegExp('water|rain|pool|swim', caseSensitive: false), Icons.shower_outlined),
  (RegExp(r'\bbed|sharing|room', caseSensitive: false), Icons.bed_rounded),
  (RegExp('floor', caseSensitive: false), Icons.layers_rounded),
  (RegExp('area|length|width|size|front|height', caseSensitive: false), Icons.square_foot_rounded),
  (RegExp('mall|market|grocery', caseSensitive: false), Icons.storefront_rounded),
  (RegExp('visit', caseSensitive: false), Icons.home_rounded),
  (RegExp('call|phone|intercom', caseSensitive: false), Icons.call_rounded),
  (RegExp('partner', caseSensitive: false), Icons.support_agent_rounded),
];
IconData _iconFor(String name) => _icons.where((x) => x.$1.hasMatch(name)).firstOrNull?.$2 ?? Icons.check_circle;

/// The photos the poster needs, so that they can be loaded before it is drawn and saved.
List<ImageProvider> posterPhotos(BrochurePosterData p) => [_exterior(p), for (final url in p.images) NetworkImage(resolveMediaUrl(url))];
ImageProvider _exterior(BrochurePosterData p) => NetworkImage(resolveMediaUrl(p.exterior ?? '/brand/poster-building.png'));

/// Loads the poster's own fonts. Without them it is drawn in the phone's font.
Future<void> posterFonts() async {
  try {
    await GoogleFonts.pendingFonts([
      for (final w in [FontWeight.w600, FontWeight.w700, FontWeight.w800, FontWeight.w900]) _m(10, w, _navy),
      _script(10, 1),
    ]).timeout(const Duration(seconds: 10));
  } catch (_) {}
}

/// The A4 brochure (794 x 1123), the same design as the website's BrochureView.tsx: change both together.
/// The server sends the words; this only draws them.
class BrochurePoster extends StatelessWidget {
  const BrochurePoster(this.p, {super.key});
  final BrochurePosterData p;

  static const size = Size(794, 1123);

  @override
  Widget build(BuildContext context) {
    // A picture, not a screen: the phone's text size must not change it.
    return MediaQuery.withNoTextScaling(
      child: SizedBox.fromSize(
        size: size,
        child: ClipRect(
          child: ColoredBox(
            color: Colors.white,
            child: Stack(
              children: [
                ..._top(),
                // The bottom band, behind the photos and the facilities.
                Positioned(
                  left: 0, right: 0, bottom: 0, height: 345,
                  child: const DecoratedBox(decoration: BoxDecoration(color: _navy, borderRadius: BorderRadius.only(topLeft: Radius.circular(60)))),
                ),
                Positioned(right: 0, top: 176, width: 300, height: 609, child: _photos()),
                Positioned(left: 24, top: 190, width: 462, height: 578, child: _what()),
                if (p.tiles.isNotEmpty) Positioned(left: 0, top: 798, width: 494, height: 178, child: _facilities()),
                ..._side(),
                ..._call(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _top() => [
        const Positioned(left: 0, right: 0, top: 0, height: 176, child: ColoredBox(color: _navy)),
        Positioned(right: 0, top: 0, width: 470, height: 176, child: Image(image: _exterior(p), fit: BoxFit.cover)),
        Positioned(
          right: 0, top: 0, width: 470, height: 176,
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [_navy, _navy.withValues(alpha: 0.1), _navy.withValues(alpha: 0), _navy.withValues(alpha: 0.45)],
                stops: const [0, 0.34, 0.58, 1],
              ),
            ),
          ),
        ),
        const Positioned(left: 32, top: 30, child: BrandLogo(height: 80)),
        Positioned(left: 34, top: 124, child: Text('Your Dream Property, Our Priority', style: _m(17, FontWeight.w600, Colors.white))),
        Positioned(
          right: 26, top: 22,
          child: Transform.rotate(
            angle: -0.07,
            child: IntrinsicWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final line in p.top)
                    Text(line, textAlign: TextAlign.right, style: _script(27, 1.15).copyWith(shadows: const [Shadow(color: Color(0x99000000), offset: Offset(0, 2), blurRadius: 6)])),
                  const SizedBox(height: 3),
                  _redLine(),
                ],
              ),
            ),
          ),
        ),
      ];

  static Widget _redLine([double? width]) =>
      Container(height: 3, width: width, decoration: BoxDecoration(color: _red, borderRadius: BorderRadius.circular(3)));

  Widget _photos() => Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(7, 7, 0, 7),
        child: p.images.isEmpty
            ? ColoredBox(
                color: _navy,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.home_rounded, size: 92, color: _yellow),
                    const SizedBox(height: 14),
                    Text('CALL FOR PHOTOS\n& SITE VISIT', textAlign: TextAlign.center, style: _m(25, FontWeight.w900, Colors.white)),
                  ],
                ),
              )
            : Column(
                children: [
                  for (final (i, url) in p.images.indexed) ...[
                    if (i > 0) const SizedBox(height: 7),
                    Expanded(child: Image(image: NetworkImage(resolveMediaUrl(url)), fit: BoxFit.cover, width: double.infinity)),
                  ],
                ],
              ),
      );

  Widget _what() => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const _Brush(['Available'], color: _red, ink: Colors.white, size: 58),
              Padding(padding: const EdgeInsets.only(left: 10), child: _Brush(p.headline, color: _yellow, ink: _navy, size: 104, maxWidth: 452)),
              if (p.underline.isNotEmpty) Padding(padding: const EdgeInsets.only(left: 4), child: _Brush([p.underline], color: _navy, ink: Colors.white, size: 34)),
              const SizedBox(height: 2),
              Row(
                children: [
                  _Brush([p.offer], color: _red, ink: Colors.white, size: 48, maxWidth: 340),
                  if (p.suitsFor != null) ...[
                    const SizedBox(width: 12),
                    Flexible(
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(color: _navy, borderRadius: BorderRadius.circular(12)),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.groups_outlined, size: 24, color: Colors.white),
                            const SizedBox(width: 7),
                            Flexible(child: Text(p.suitsFor!.toUpperCase(), maxLines: 2, overflow: TextOverflow.ellipsis, style: _m(13.5, FontWeight.w800, Colors.white, 1.15))),
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.location_on, size: 50, color: _red),
                  const SizedBox(width: 10),
                  Expanded(child: Text(p.near.toUpperCase(), maxLines: 2, overflow: TextOverflow.ellipsis, style: _m(21, FontWeight.w800, _navy))),
                ],
              ),
              const SizedBox(height: 4),
              _Brush(p.locality, color: _yellow, ink: _navy, size: 48, angle: -0.026),
            ],
          ),
          Row(
            children: [
              for (final (i, b) in p.boxes.indexed) ...[
                if (i > 0) const SizedBox(width: 12),
                Expanded(child: _moneyBox(b.$1, b.$2, red: i == 0)),
              ],
            ],
          ),
        ],
      );

  static Widget _moneyBox(String label, String value, {required bool red}) => Container(
        height: 92,
        padding: const EdgeInsets.fromLTRB(8, 10, 8, 12),
        decoration: BoxDecoration(color: red ? _red : _navy, borderRadius: BorderRadius.circular(16)),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            FittedBox(fit: BoxFit.scaleDown, child: Text(label, style: _m(18, FontWeight.w800, Colors.white))),
            Flexible(child: FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: _m(42, FontWeight.w900, red ? Colors.white : _yellow, 1.15)))),
          ],
        ),
      );

  Widget _facilities() {
    final big = p.tiles.length <= 4 ? 1.35 : 1.0;
    Widget tile((String, String) x, bool line) => Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 5),
            decoration: line ? const BoxDecoration(border: Border(left: BorderSide(color: Color(0xFFC9D3E8)))) : null,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                CircleAvatar(radius: 18 * big, backgroundColor: _navy, child: Icon(_iconFor(x.$2), size: 21 * big, color: _yellow)),
                const SizedBox(height: 5),
                if (x.$1.isNotEmpty) Text(x.$1, maxLines: 1, overflow: TextOverflow.ellipsis, style: _m(12.5 * big, FontWeight.w800, _navy)),
                Text(x.$2.toUpperCase(), textAlign: TextAlign.center, maxLines: x.$1.isEmpty ? 2 : 1, overflow: TextOverflow.ellipsis, style: _m(10.5 * big, FontWeight.w700, _navy)),
              ],
            ),
          ),
        );
    return Container(
      padding: const EdgeInsets.fromLTRB(24, 10, 14, 10),
      decoration: const BoxDecoration(color: Color(0xFFF3F6FC), borderRadius: BorderRadius.horizontal(right: Radius.circular(26))),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          for (var row = 0; row < p.tiles.length; row += 4)
            Row(children: [for (final (i, x) in p.tiles.skip(row).take(4).indexed) tile(x, i > 0)]),
        ],
      ),
    );
  }

  List<Widget> _side() => [
        Positioned(
          right: 20, top: 806, width: 262,
          child: Transform.rotate(
            angle: -0.07,
            child: Column(
              children: [
                for (final w in p.side) FittedBox(fit: BoxFit.scaleDown, child: Text(w, style: _script(34, 1.12))),
                const SizedBox(height: 6),
                _redLine(150),
              ],
            ),
          ),
        ),
        Positioned(
          right: 20, top: 972, width: 210,
          child: Column(
            children: [
              const Icon(Icons.home_outlined, size: 52, color: _yellow),
              const SizedBox(height: 4),
              Text(p.end, textAlign: TextAlign.center, style: _m(15, FontWeight.w700, Colors.white, 1.25)),
            ],
          ),
        ),
      ];

  List<Widget> _call() => [
        const Positioned(
          left: 20, top: 978,
          child: Row(
            children: [
              Icon(Icons.campaign_outlined, size: 36, color: _yellow),
              SizedBox(width: 6),
              _Brush(['Brokerage apply'], color: _red, ink: Colors.white, size: 20, angle: -0.026),
            ],
          ),
        ),
        Positioned(
          left: 20, top: 1014, width: 520, height: 62,
          child: Container(
            padding: const EdgeInsets.fromLTRB(7, 0, 20, 0),
            decoration: BoxDecoration(color: _yellow, borderRadius: BorderRadius.circular(31)),
            child: Row(
              children: [
                const CircleAvatar(radius: 24, backgroundColor: _red, child: Icon(Icons.call_rounded, size: 28, color: Colors.white)),
                const SizedBox(width: 14),
                Expanded(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text(p.phone ?? 'CALL TODAY', style: _m(p.phone == null ? 34 : 53, FontWeight.w900, _navy, 1).copyWith(letterSpacing: 0.5)),
                  ),
                ),
              ],
            ),
          ),
        ),
        Positioned(
          left: 24, right: 24, bottom: 10,
          child: Row(
            children: [
              Expanded(child: Text(p.partner, maxLines: 1, overflow: TextOverflow.ellipsis, style: _m(18, FontWeight.w800, _yellow))),
              const SizedBox(width: 16),
              Text(p.footer, style: _m(13, FontWeight.w700, Colors.white)),
            ],
          ),
        ),
      ];
}

/// Heavy capitals on a stroke of paint. A long line is made smaller until it fits.
class _Brush extends StatelessWidget {
  const _Brush(this.lines, {required this.color, required this.ink, required this.size, this.maxWidth = 458, this.angle = -0.052});
  final List<String> lines;
  final Color color;
  final Color ink;
  final double size;
  final double maxWidth;
  final double angle;

  @override
  Widget build(BuildContext context) => Transform.rotate(
        angle: angle,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: maxWidth),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: CustomPaint(
              painter: _PaintStroke(color),
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: size * 0.4 + 14, vertical: size * 0.1),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [for (final l in lines) Text(l.toUpperCase(), softWrap: false, style: _m(size, FontWeight.w900, ink, 1.02).copyWith(letterSpacing: -0.5))],
                ),
              ),
            ),
          ),
        ),
      );
}

class _PaintStroke extends CustomPainter {
  const _PaintStroke(this.color);
  final Color color;

  /// The website's brush outline, on a 400 x 100 sheet.
  static const _outline = [
    (7, 10), (22, 5), (90, 8), (180, 2), (300, 6), (372, 3), (396, 9), (382, 14), (399, 21), (386, 27), (394, 38), (388, 46), (400, 55), (387, 61), (396, 72),
    (384, 79), (392, 90), (360, 94), (250, 97), (140, 93), (60, 99), (16, 94), (3, 88), (13, 80), (1, 70), (11, 62), (4, 50), (12, 40), (0, 30), (12, 22),
  ];

  @override
  void paint(Canvas canvas, Size size) => canvas.drawPath(
        Path()..addPolygon([for (final (x, y) in _outline) Offset(x * size.width / 400, y * size.height / 100)], true),
        Paint()..color = color,
      );

  @override
  bool shouldRepaint(_PaintStroke old) => old.color != color;
}
