import 'package:flutter/material.dart';

import '../../../core/router/tab_roots.dart';
import '../../../core/widgets/bottom_tab_shell.dart';

/// Bottom-tab shell for the public section: Home, Explore, Ranking and Account.
class ConsumerShell extends StatelessWidget {
  const ConsumerShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => BottomTabShell(tabs: PanelTabs.consumer, child: child);
}
