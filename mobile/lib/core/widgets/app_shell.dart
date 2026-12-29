import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../features/agent/buzzer/agent_buzzer_overlay.dart';
import '../../providers/agent_auth_provider.dart';
import '../router/tab_roots.dart';
import 'nav_dock.dart';

/// The frame around every screen of the app: the page on top, the one bottom bar below. While a channel partner is
/// signed in it also carries the buzzer, so it rings on any screen.
class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final partner = context.select<AgentAuthProvider, bool>((a) => a.isLoggedIn);
    final uri = GoRouterState.of(context).uri;
    final tabs = PanelTabs.barFor(partner: partner);
    // While typing, the keyboard takes the place of the bar.
    final typing = MediaQuery.viewInsetsOf(context).bottom > 0;
    return Scaffold(
      // The screen inside has its own Scaffold and handles the keyboard itself.
      resizeToAvoidBottomInset: false,
      body: partner ? AgentBuzzerOverlay(child: child) : child,
      bottomNavigationBar: typing
          ? null
          : NavDock(
              items: [for (final t in tabs) NavDockItem(icon: t.icon, activeIcon: t.activeIcon, label: t.label, raised: t.raised)],
              currentIndex: PanelTabs.indexFor(uri.path, partner: partner),
              onTap: (i) {
                if (uri.toString() != tabs[i].path) context.go(tabs[i].path);
              },
            ),
    );
  }
}
