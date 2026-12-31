import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../notifications/notification_bell.dart';
import '../router/back_dispatcher.dart';
import '../router/tab_roots.dart';
import '../theme/app_spacing.dart';
import 'brand_logo.dart';

/// A "back" arrow. The released app's icon font has no back arrow glyph, so this mirrors the forward arrow.
class BackArrowIcon extends StatelessWidget {
  const BackArrowIcon({super.key, this.size, this.color});

  final double? size;
  final Color? color;

  @override
  Widget build(BuildContext context) =>
      Transform.flip(flipX: true, child: Icon(Icons.arrow_forward_rounded, size: size, color: color, semanticLabel: 'Back'));
}

/// Goes back to the previous screen, like the phone's back button (see [AppBackDispatcher]).
void goOneStepBack(BuildContext context) {
  final dispatcher = AppBackDispatcher.instance;
  if (dispatcher != null) {
    dispatcher.goBackFromArrow(context);
    return;
  }
  final nav = Navigator.of(context);
  if (nav.canPop()) nav.pop();
}

/// The header of every inner screen: night navy with the logo's construction lines, a back arrow (except on the
/// screens that are a bottom tab) and the brand mark at the end. Same arguments as the usual [AppBar].
class BackAppBar extends StatelessWidget implements PreferredSizeWidget {
  const BackAppBar({super.key, this.title, this.actions, this.bottom, this.showBack = true}) : _logo = false;

  /// For the sign-in screens: taller, with the full logo drawing itself in the middle.
  const BackAppBar.logo({super.key})
      : _logo = true,
        title = null,
        actions = null,
        bottom = null,
        showBack = true;

  final Widget? title;
  final List<Widget>? actions;
  final PreferredSizeWidget? bottom;
  final bool showBack;
  final bool _logo;

  double get _height => _logo ? 104 : 60;

  @override
  Size get preferredSize => Size.fromHeight(_height + (bottom?.preferredSize.height ?? 0));

  @override
  Widget build(BuildContext context) {
    Widget? lead;
    if (showBack) {
      String path = '';
      // Only for the router's own pages: on a page opened with Navigator.push inside the shell,
      // GoRouterState.of never returns (go_router 14 keeps finding the same navigator) and the app freezes.
      if (ModalRoute.of(context)?.settings is Page) {
        try {
          path = GoRouterState.of(context).uri.path;
        } catch (_) {}
      }
      final canPop = ModalRoute.canPopOf(context) ?? false;
      // The screens that are a bottom tab have no back arrow; every other screen has one.
      final canGoBack = PanelTabs.rootPaths.contains(path) ? canPop : (canPop || AppBackDispatcher.parentOf(path) != null);
      if (canGoBack) {
        lead = IconButton(
          icon: const BackArrowIcon(),
          tooltip: 'Back',
          onPressed: () => goOneStepBack(context),
        );
      }
    }
    return AppBar(
      toolbarHeight: _height,
      leading: lead,
      automaticallyImplyLeading: false,
      titleSpacing: lead == null ? AppSpacing.s20 : 0,
      centerTitle: _logo,
      title: _logo
          ? TweenAnimationBuilder<double>(
              tween: Tween(begin: MediaQuery.disableAnimationsOf(context) ? 1 : 0, end: 1),
              duration: const Duration(milliseconds: 1200),
              builder: (context, t, _) => BrandLogo(height: 54, progress: t, glow: true),
            )
          : title,
      actions: [
        ...?actions,
        // On the screens that are a bottom tab, like on the other main tabs.
        if (!_logo && lead == null) const NotificationBell(),
        if (!_logo)
          const Padding(
            padding: EdgeInsets.only(left: AppSpacing.xs, right: AppSpacing.md),
            child: BrandMark(size: 30),
          ),
      ],
      bottom: bottom,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(bottom: Radius.circular(AppRadius.xl))),
      flexibleSpace: const ClipRRect(
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(AppRadius.xl)),
        child: BlueprintBackground(child: SizedBox.expand()),
      ),
    );
  }
}
