import 'package:flutter/material.dart';

import '../notifications/notification_bell.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'back_app_bar.dart';
import 'brand_logo.dart';

/// The pinned top bar of the main tabs: the full logo on the left, the screen's actions on the right.
class BrandBar extends StatelessWidget {
  const BrandBar({super.key, this.actions = const []});

  final List<Widget> actions;

  static const double height = 60;

  @override
  Widget build(BuildContext context) {
    final canPop = ModalRoute.canPopOf(context) ?? false;
    return SliverAppBar(
      pinned: true,
      toolbarHeight: height,
      automaticallyImplyLeading: false,
      leading: canPop ? IconButton(icon: const BackArrowIcon(), tooltip: 'Back', onPressed: () => goOneStepBack(context)) : null,
      titleSpacing: canPop ? 0 : AppSpacing.screenPadding(MediaQuery.sizeOf(context).width),
      title: const BrandLogo(height: 32),
      actions: [...actions, const NotificationBell(), const SizedBox(width: AppSpacing.sm)],
    );
  }
}

/// A rounded night card with the logo's construction lines.
class NightPanel extends StatelessWidget {
  const NightPanel({super.key, required this.child, this.padding = const EdgeInsets.all(AppSpacing.s20)});

  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        child: BlueprintBackground(child: SizedBox(width: double.infinity, child: Padding(padding: padding, child: child))),
      );
}

/// Three or so numbers side by side on a night surface.
class NightStats extends StatelessWidget {
  const NightStats(this.stats, {super.key});

  final List<(IconData icon, String value, String label)> stats;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final (i, (icon, value, label)) in stats.indexed) ...[
              if (i > 0) const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(AppSpacing.s12),
                  decoration: BoxDecoration(color: AppColors.nightRaised, borderRadius: BorderRadius.circular(AppRadius.md)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(icon, size: 18, color: AppColors.primaryNeon),
                      const SizedBox(height: 6),
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: Text(value, style: AppTextStyles.h3.copyWith(color: AppColors.onNight)),
                      ),
                      Text(label, maxLines: 2, overflow: TextOverflow.ellipsis, style: AppTextStyles.small.copyWith(color: AppColors.onNightMuted)),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      );
}

/// A main tab: the logo bar, a night header that belongs to the page, then the page itself.
class BrandPage extends StatelessWidget {
  const BrandPage({super.key, required this.header, required this.children, this.actions = const [], this.onRefresh});

  final Widget header;
  final List<Widget> children;
  final List<Widget> actions;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    final page = CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        BrandBar(actions: actions),
        SliverToBoxAdapter(
          child: ClipRRect(
            borderRadius: const BorderRadius.vertical(bottom: Radius.circular(AppRadius.xl)),
            child: BlueprintBackground(
              flat: true,
              child: SizedBox(
                width: double.infinity,
                child: Padding(padding: EdgeInsets.fromLTRB(h, AppSpacing.sm, h, AppSpacing.lg), child: header),
              ),
            ),
          ),
        ),
        SliverPadding(
          padding: EdgeInsets.fromLTRB(h, AppSpacing.md, h, AppSpacing.lg),
          sliver: SliverList.list(children: children),
        ),
      ],
    );
    return Scaffold(
      backgroundColor: AppColors.background,
      body: onRefresh == null
          ? page
          : RefreshIndicator(
              color: AppColors.primary,
              edgeOffset: MediaQuery.paddingOf(context).top + BrandBar.height,
              onRefresh: onRefresh!,
              child: page,
            ),
    );
  }
}
