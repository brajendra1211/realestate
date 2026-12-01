import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../router/tab_roots.dart';
import 'nav_dock.dart';

/// Screen frame with the bottom tab bar. Screens that are not one of the tabs (details, forms, …)
/// keep the bar and highlight [fallbackIndex] (for example "More").
class BottomTabShell extends StatelessWidget {
  const BottomTabShell({super.key, required this.tabs, required this.child, this.fallbackIndex = 0, this.wrap});

  final List<TabSpec> tabs;
  final Widget child;
  final int fallbackIndex;

  /// Optional wrapper around the page (the partner shell mounts the buzzer overlay here).
  final Widget Function(Widget child)? wrap;

  int _indexFor(String path) {
    final i = tabs.indexWhere((t) => path == t.path || (t.path != '/' && path.startsWith('${t.path}/')));
    return i < 0 ? fallbackIndex : i;
  }

  @override
  Widget build(BuildContext context) {
    final path = GoRouterState.of(context).uri.path;
    final index = _indexFor(path);
    return Scaffold(
      // The screen inside has its own Scaffold and handles the keyboard itself.
      resizeToAvoidBottomInset: false,
      body: wrap == null ? child : wrap!(child),
      bottomNavigationBar: NavDock(
        items: [for (final t in tabs) NavDockItem(icon: t.icon, activeIcon: t.activeIcon, label: t.label)],
        currentIndex: index,
        onTap: (i) {
          if (path != tabs[i].path) context.go(tabs[i].path);
        },
      ),
    );
  }
}
