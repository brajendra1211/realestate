import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../router/back_dispatcher.dart';
import '../router/tab_roots.dart';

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

/// App bar with a back arrow on every screen (except the very first one).
/// Same arguments as the usual [AppBar] for the ones this app uses.
class BackAppBar extends StatelessWidget implements PreferredSizeWidget {
  const BackAppBar({
    super.key,
    this.title,
    this.actions,
    this.bottom,
    this.leading,
    this.backgroundColor,
    this.foregroundColor,
    this.elevation,
    this.centerTitle,
    this.showBack = true,
  });

  final Widget? title;
  final List<Widget>? actions;
  final PreferredSizeWidget? bottom;
  final Widget? leading;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final double? elevation;
  final bool? centerTitle;
  final bool showBack;

  @override
  Size get preferredSize => Size.fromHeight(kToolbarHeight + (bottom?.preferredSize.height ?? 0));

  @override
  Widget build(BuildContext context) {
    Widget? lead = leading;
    if (lead == null && showBack) {
      String path = '';
      try {
        path = GoRouterState.of(context).uri.path;
      } catch (_) {}
      // The screens that are a bottom tab have no back arrow; every other screen has one.
      final isTabRoot = PanelTabs.rootPaths.contains(path);
      final canGoBack = !isTabRoot && (Navigator.of(context).canPop() || AppBackDispatcher.parentOf(path) != null);
      if (canGoBack) {
        lead = IconButton(
          icon: const BackArrowIcon(),
          tooltip: 'Back',
          onPressed: () => goOneStepBack(context),
        );
      }
    }
    return AppBar(
      leading: lead,
      automaticallyImplyLeading: false,
      title: title,
      actions: actions,
      bottom: bottom,
      backgroundColor: backgroundColor,
      foregroundColor: foregroundColor,
      elevation: elevation,
      centerTitle: centerTitle,
    );
  }
}
