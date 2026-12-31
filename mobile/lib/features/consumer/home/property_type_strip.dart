import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/property_type_options.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/widgets/house_border.dart';
import '../../../core/widgets/pressable.dart';
import '../../../core/widgets/property_type_field.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../models/public_listing.dart';

/// Every property type as a small house with the photo of a real home of that type in it, drifting slowly from right
/// to left without an end. A finger stops it (tap, or swipe either way) and it moves on a little later. It stands still when the
/// phone asks for less motion.
class PropertyTypeStrip extends StatefulWidget {
  const PropertyTypeStrip({super.key, required this.homes, required this.onPick});

  /// All homes on the app: they give each type its photo and its count. Null = still loading.
  final List<PublicListingSummary>? homes;
  final ValueChanged<String> onPick;

  @override
  State<PropertyTypeStrip> createState() => _PropertyTypeStripState();
}

class _PropertyTypeStripState extends State<PropertyTypeStrip> with SingleTickerProviderStateMixin {
  static const _speed = 28.0; // pixels a second

  late final Ticker _ticker = createTicker(_tick);
  ScrollController? _scroll;
  ScrollPosition? _page; // the home page's own up-down scroll
  late bool _still;
  Duration _last = Duration.zero;
  bool _held = false;
  double _rest = 0; // seconds left before it moves on after a touch

  /// Tile and the gap after it; wider for people who read with large text.
  double get _extent => 146 + 46 * MediaQuery.textScalerOf(context).scale(1);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context) || MediaQuery.accessibleNavigationOf(context);
    // Starts far from the beginning, so it can also be swiped back.
    _scroll ??= ScrollController(initialScrollOffset: _still ? 0 : _extent * kPropertyTypeOptions.length * 100);
    _page?.removeListener(_sync);
    _page = Scrollable.maybeOf(context)?.position?..addListener(_sync);
    _sync();
  }

  @override
  void dispose() {
    _page?.removeListener(_sync);
    _ticker.dispose();
    _scroll?.dispose();
    super.dispose();
  }

  /// Runs only while the strip can be on the screen, so it costs no battery further down the page.
  void _sync() {
    final page = _page;
    final away = page != null && page.hasViewportDimension && page.hasPixels && page.pixels > page.viewportDimension;
    final run = !_still && !away;
    if (run && !_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    } else if (!run) {
      _ticker.stop();
    }
  }

  void _tick(Duration now) {
    final seconds = (now - _last).inMicroseconds / 1e6;
    _last = now;
    final scroll = _scroll!;
    if (_held || !scroll.hasClients || scroll.position.isScrollingNotifier.value) return;
    if (_rest > 0) {
      _rest -= seconds;
    } else if (seconds < 0.1) {
      // A longer gap means the app was away: no jump for the missed time.
      scroll.jumpTo(scroll.offset + _speed * seconds);
    }
  }

  void _letGo(PointerEvent _) {
    _held = false;
    _rest = 1.5;
  }

  @override
  Widget build(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    const below = AppSpacing.lg; // room for the shadow
    final byType = <String, List<PublicListingSummary>>{};
    for (final home in widget.homes ?? const <PublicListingSummary>[]) {
      byType.putIfAbsent(propertyTypeChoice(home.propertyType)!, () => []).add(home);
    }
    String? photo(String type) => byType[type]?.where((l) => l.images.isNotEmpty).firstOrNull?.coverImageUrl;
    final all = [for (final (_, type) in kPropertyTypeOptions) type];
    // The ones with a photo come first.
    final types = [...all.where((t) => photo(t) != null), ...all.where((t) => photo(t) == null)];
    return SizedBox(
      height: below + 202 + 40 * MediaQuery.textScalerOf(context).scale(1),
      child: Listener(
        onPointerDown: (_) => _held = true,
        onPointerUp: _letGo,
        onPointerCancel: _letGo,
        child: ListView.builder(
          controller: _scroll,
          scrollDirection: Axis.horizontal,
          padding: EdgeInsets.fromLTRB(h, 0, h, below),
          itemExtent: _extent,
          itemCount: _still ? types.length : null,
          itemBuilder: (context, i) {
            final type = types[i % types.length];
            return Padding(
              padding: const EdgeInsets.only(right: AppSpacing.s12),
              child: widget.homes == null
                  ? const Padding(padding: EdgeInsets.only(top: _roofGap), child: ClipPath(clipper: ShapeBorderClipper(shape: _house), child: Skeleton()))
                  : _HouseCard(
                      type: type,
                      photo: photo(type),
                      count: byType[type]?.length ?? 0,
                      // With no homes at all the list did not load, and nothing can be said about any type.
                      comingSoon: byType.isNotEmpty && !byType.containsKey(type),
                      onTap: () => widget.onPick(type),
                    ),
            );
          },
        ),
      ),
    );
  }
}

const _house = HouseBorder(gable: 50, radius: 22);
const _roofGap = 12.0; // between the roof line and the house under it

/// A house with a photo in it, the logo's roof line above it and the name on its night-blue ground floor.
class _HouseCard extends StatelessWidget {
  const _HouseCard({required this.type, required this.photo, required this.count, required this.comingSoon, required this.onTap});

  final String type;
  final String? photo;
  final int count;
  final bool comingSoon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final icon = BlueprintBackground(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.only(top: AppSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(kPropertyTypeIcons[type], size: 100, color: AppColors.primaryNeon),
              if (comingSoon) Text('Coming soon', style: AppTextStyles.h3.copyWith(color: AppColors.onNight)),
            ],
          ),
        ),
      ),
    );
    return Pressable(
      child: CustomPaint(
        painter: const _RoofPainter(),
        child: Padding(
          padding: const EdgeInsets.only(top: _roofGap),
          child: DecoratedBox(
            decoration: const ShapeDecoration(shape: _house, shadows: AppColors.cardShadow),
            child: Material(
              color: AppColors.night,
              shape: _house,
              clipBehavior: Clip.antiAlias,
              child: Stack(
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(
                        child: photo == null
                            ? icon
                            : CachedNetworkImage(
                                imageUrl: resolveMediaUrl(photo!),
                                fit: BoxFit.cover,
                                placeholder: (_, _) => const ColoredBox(color: AppColors.primaryLight),
                                errorWidget: (_, _, _) => icon,
                              ),
                      ),
                      SizedBox(
                        // One line needs less room than two.
                        height: count > 0 ? 16 + 40 * MediaQuery.textScalerOf(context).scale(1) : 14 + 24 * MediaQuery.textScalerOf(context).scale(1),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    FittedBox(
                                      fit: BoxFit.scaleDown,
                                      child: Text(propertyTypeShortLabel(type), style: AppTextStyles.bodyBold.copyWith(color: AppColors.onNight)),
                                    ),
                                    if (count > 0)
                                      Text(
                                        count == 1 ? '1 property' : '$count properties',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: AppTextStyles.small.copyWith(color: AppColors.primaryNeon),
                                      ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: AppSpacing.xs),
                              const Icon(Icons.arrow_forward_rounded, size: 18, color: AppColors.primaryNeon),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  // On top, so the touch ripple shows over the photo too.
                  Positioned.fill(child: Material(type: MaterialType.transparency, child: InkWell(onTap: onTap))),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The roof line that floats over the house, like the one over the logo.
class _RoofPainter extends CustomPainter {
  const _RoofPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final middle = size.width / 2, eave = _house.gable;
    // The ridge is rounded like the house's, so the gap stays even.
    final slope = Offset(middle, eave) / Offset(middle, eave).distance * _house.radius;
    canvas.drawPath(
      Path()
        ..moveTo(2, eave)
        ..lineTo(middle - slope.dx, slope.dy + 2)
        ..quadraticBezierTo(middle, 2, middle + slope.dx, slope.dy + 2)
        ..lineTo(size.width - 2, eave),
      Paint()
        ..color = AppColors.primary
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(_RoofPainter old) => false;
}
