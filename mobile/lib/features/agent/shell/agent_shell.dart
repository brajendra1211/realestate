import 'package:flutter/material.dart';

import '../../../core/router/tab_roots.dart';
import '../../../core/widgets/bottom_tab_shell.dart';
import '../buzzer/agent_buzzer_overlay.dart';

/// Shell for the signed-in partner: five bottom tabs (Home, Listings, Requests, Leads, More) and no
/// buttons at the top. Every other module is one tap away in "More". The buzzer is mounted here so it
/// rings on any screen.
class AgentShell extends StatelessWidget {
  const AgentShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return BottomTabShell(
      tabs: PanelTabs.agent,
      fallbackIndex: 4, // any other partner screen lives under "More"
      wrap: (c) => AgentBuzzerOverlay(child: c),
      child: child,
    );
  }
}
