import 'package:flutter/material.dart';

import 'route_paths.dart';

/// One bottom-bar tab: where it goes and how it looks (outlined icon when idle, filled when selected).
class TabSpec {
  const TabSpec(this.icon, this.activeIcon, this.label, this.path);

  final IconData icon;
  final IconData activeIcon;
  final String label;
  final String path;
}

/// The bottom tabs of every panel. Every signed-in role works from the bottom bar; there are no
/// menu or profile buttons at the top of the screen.
///
/// Only icons that exist in the installed Android release's icon font may be used here and anywhere
/// else (see test/icons_test.dart): an icon added after a release shows up as a wrong glyph until the
/// next full release.
class PanelTabs {
  PanelTabs._();

  static const consumer = [
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.home),
    TabSpec(Icons.search, Icons.search_rounded, 'Explore', RoutePaths.search),
    TabSpec(Icons.leaderboard_outlined, Icons.bar_chart_rounded, 'Ranking', RoutePaths.leaderboard),
    TabSpec(Icons.person_outline, Icons.person, 'Account', RoutePaths.account),
  ];

  static const agent = [
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.agentDashboard),
    TabSpec(Icons.apartment_outlined, Icons.apartment_rounded, 'Listings', RoutePaths.agentListings),
    TabSpec(Icons.notifications_active_outlined, Icons.notifications_active_rounded, 'Requests', RoutePaths.agentOwnerRequests),
    TabSpec(Icons.person_search_outlined, Icons.person_search_rounded, 'Leads', RoutePaths.agentBuyerLeads),
    TabSpec(Icons.dashboard_outlined, Icons.dashboard_outlined, 'More', RoutePaths.agentMore),
  ];

  static const buyer = [
    TabSpec(Icons.dashboard_outlined, Icons.dashboard_outlined, 'Dashboard', RoutePaths.buyerDashboard),
    TabSpec(Icons.shopping_cart_outlined, Icons.shopping_cart_outlined, 'Cart', RoutePaths.buyerCart),
    TabSpec(Icons.payments_outlined, Icons.payment_rounded, 'Payments', RoutePaths.buyerPayments),
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  static const investor = [
    TabSpec(Icons.dashboard_outlined, Icons.dashboard_outlined, 'Dashboard', RoutePaths.investorDashboard),
    TabSpec(Icons.folder_outlined, Icons.folder_open_outlined, 'Documents', RoutePaths.investorDocuments),
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  static const owner = [
    TabSpec(Icons.receipt_long_outlined, Icons.receipt_long_outlined, 'My status', RoutePaths.ownerStatus),
    TabSpec(Icons.add_home_work_outlined, Icons.add_home_work_rounded, 'List property', RoutePaths.ownerStart),
    TabSpec(Icons.home_outlined, Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  static const List<List<TabSpec>> groups = [consumer, agent, buyer, investor, owner];

  /// Screens that ARE a bottom tab: they show no back arrow in their app bar.
  static final Set<String> rootPaths = {
    for (final tabs in groups)
      for (final t in tabs) t.path,
  };

  /// The tab bar a path belongs to as one of its tabs (null for any other screen). The public home is a tab of
  /// several bars; it counts as the public one.
  static List<TabSpec>? groupOf(String path) {
    if (path == RoutePaths.home) return consumer;
    for (final tabs in groups) {
      if (tabs.any((t) => t.path == path)) return tabs;
    }
    return null;
  }
}
