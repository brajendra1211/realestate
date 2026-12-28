import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

class NavDockItem {
  const NavDockItem({required this.icon, required this.label, IconData? activeIcon, this.raised = false}) : activeIcon = activeIcon ?? icon;

  final IconData icon;

  /// Shown instead of [icon] when this tab is selected (usually the filled version).
  final IconData activeIcon;
  final String label;
  final bool raised;
}

/// Bottom tab bar. The logo's roof slides over the selected tab, so the icon under it becomes the house.
class NavDock extends StatelessWidget {
  const NavDock({
    super.key,
    required this.items,
    required this.currentIndex,
    required this.onTap,
  });

  final List<NavDockItem> items;
  final int currentIndex;
  final ValueChanged<int> onTap;

  static const double _height = 68;
  static const Duration _move = Duration(milliseconds: 340);

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.xl)),
        boxShadow: [BoxShadow(color: Color(0x1A0B2A45), blurRadius: 24, offset: Offset(0, -6))],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: _height,
          child: LayoutBuilder(
            builder: (context, box) {
              final w = box.maxWidth / items.length;
              final onRaised = items[currentIndex].raised;
              return Stack(
                clipBehavior: Clip.none,
                children: [
                  AnimatedPositioned(
                    duration: _move,
                    curve: Curves.easeOutCubic,
                    left: w * currentIndex + w / 2 - 17,
                    top: 7,
                    child: AnimatedOpacity(
                      duration: const Duration(milliseconds: 160),
                      opacity: onRaised ? 0 : 1,
                      child: const CustomPaint(size: Size(34, 9), painter: _RoofPainter()),
                    ),
                  ),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (var i = 0; i < items.length; i++) Expanded(child: _tab(context, items[i], i)),
                    ],
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _tab(BuildContext context, NavDockItem item, int i) {
    final active = i == currentIndex;
    return Semantics(
      button: true,
      selected: active,
      child: InkResponse(
        radius: 40,
        onTap: () {
          HapticFeedback.selectionClick();
          onTap(i);
        },
        child: Column(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            if (item.raised)
              // The round button stands above the bar without making the bar taller.
              SizedBox(
                height: 34,
                child: OverflowBox(
                  maxHeight: 56,
                  maxWidth: 56,
                  alignment: Alignment.bottomCenter,
                  child: AnimatedScale(
                    duration: _move,
                    curve: Curves.easeOutBack,
                    scale: active ? 1.08 : 1,
                    child: Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        gradient: AppColors.gradientPrimary,
                        shape: BoxShape.circle,
                        border: Border.all(color: AppColors.surface, width: 3),
                        boxShadow: AppColors.neonGlow,
                      ),
                      child: Icon(active ? item.activeIcon : item.icon, size: 25, color: AppColors.textOnPrimary),
                    ),
                  ),
                ),
              )
            else
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 220),
                transitionBuilder: (c, a) => ScaleTransition(scale: Tween(begin: 0.7, end: 1.0).animate(a), child: FadeTransition(opacity: a, child: c)),
                child: Icon(
                  active ? item.activeIcon : item.icon,
                  key: ValueKey(active),
                  size: 25,
                  color: active ? AppColors.primaryDark : AppColors.textMuted,
                ),
              ),
            const SizedBox(height: 3),
            // The bar has a fixed height, so its labels follow large system text only up to a point.
            MediaQuery.withClampedTextScaling(
              maxScaleFactor: 1.15,
              child: Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.small.copyWith(
                  color: active ? AppColors.primaryDark : AppColors.textSecondary,
                  fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }
}

class _RoofPainter extends CustomPainter {
  const _RoofPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawPath(
      Path()
        ..moveTo(2, size.height - 2)
        ..lineTo(size.width / 2, 2)
        ..lineTo(size.width - 2, size.height - 2),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = 3
        ..shader = AppColors.gradientPrimary.createShader(Offset.zero & size),
    );
  }

  @override
  bool shouldRepaint(_RoofPainter old) => false;
}
