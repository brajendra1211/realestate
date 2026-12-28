import 'package:flutter/material.dart';

import 'route_paths.dart';

/// One bottom-bar tab: where it goes and how it looks (outlined icon when idle, filled when selected).
class TabSpec {
  const TabSpec(this.icon, this.activeIcon, this.label, this.path, {this.raised = false});

  final IconData icon;
  final IconData activeIcon;
  final String label;
  final String path;

  /// The round button in the middle of the bar.
  final bool raised;
}

/// The bottom bar. There is one bar with five places, on every screen, for everybody: Home is always the first tab
/// and Profile always the last. Only the three in between differ for a signed-in channel partner.
///
/// Only icons that exist in the installed Android release's icon font may be used here and anywhere
/// else (see test/icons_test.dart): an icon added after a release shows up as a wrong glyph until the
/// next full release.
class PanelTabs {
  PanelTabs._();

  static const customer = [
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.home),
    TabSpec(Icons.search, Icons.search_rounded, 'Explore', RoutePaths.search),
    TabSpec(Icons.add, Icons.add, 'List', RoutePaths.ownerStart, raised: true),
    TabSpec(Icons.receipt_long_outlined, Icons.receipt_long_outlined, 'Activity', RoutePaths.activity),
    TabSpec(Icons.person_outline, Icons.person, 'Profile', RoutePaths.account),
  ];

  static const agent = [
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.agentDashboard),
    TabSpec(Icons.apartment_outlined, Icons.apartment_rounded, 'Listings', RoutePaths.agentListings),
    TabSpec(Icons.notifications_active_outlined, Icons.notifications_active_rounded, 'Requests', RoutePaths.agentOwnerRequests, raised: true),
    TabSpec(Icons.person_search_outlined, Icons.person_search_rounded, 'Leads', RoutePaths.agentBuyerLeads),
    TabSpec(Icons.person_outline, Icons.person, 'Profile', RoutePaths.account),
  ];

  /// "Activity" opens the page of whoever is signed in (see the /activity redirect in the router).
  static const activityPages = [RoutePaths.buyerDashboard, RoutePaths.ownerStatus, RoutePaths.investorDashboard, RoutePaths.activity];

  /// Screens that ARE a bottom tab: they show no back arrow in their app bar.
  static final Set<String> rootPaths = {
    for (final t in [...customer, ...agent]) t.path,
    ...activityPages,
  };

  static List<TabSpec> barFor({required bool partner}) => partner ? agent : customer;

  /// The tab bar a path belongs to as one of its tabs (null for any other screen).
  static List<TabSpec>? groupOf(String path, {bool partner = false}) {
    if (path == RoutePaths.account) return barFor(partner: partner);
    if (activityPages.contains(path)) return customer;
    for (final tabs in [customer, agent]) {
      if (tabs.any((t) => t.path == path)) return tabs;
    }
    return null;
  }

  /// Which tab is lit on a screen. Every screen belongs to one, so the bar never looks lost.
  static int indexFor(String path, {required bool partner}) {
    bool under(String p) => path == p || path.startsWith('$p/');
    if (partner) {
      if (path == RoutePaths.home || under(RoutePaths.agentDashboard) || under(RoutePaths.agentTasks)) return 0;
      if (under(RoutePaths.agentListings) || under(RoutePaths.agentSelfListings) || path.startsWith('/listing/')) return 1;
      if (under(RoutePaths.agentOwnerRequests)) return 2;
      if (under(RoutePaths.agentBuyerLeads) || under(RoutePaths.agentDispatch)) return 3;
      return 4;
    }
    if (path == RoutePaths.home || under(RoutePaths.leaderboard)) return 0;
    if (under(RoutePaths.search) || path.startsWith('/listing/') || path.startsWith('/shop/') || path.startsWith('/rate/')) return 1;
    if (under(RoutePaths.ownerStart)) return 2;
    if (path.endsWith('/login') || path.endsWith('/verify')) return 4;
    if (path.startsWith('/buyer/') || path.startsWith('/owner/') || path.startsWith('/investor/') || path == RoutePaths.activity) return 3;
    return 4;
  }
}
