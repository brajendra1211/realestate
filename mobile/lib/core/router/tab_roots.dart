import 'package:flutter/material.dart';

import 'route_paths.dart';

/// One bottom-bar tab: where it goes and how it looks.
class TabSpec {
  const TabSpec(this.icon, this.label, this.path);

  final IconData icon;
  final String label;
  final String path;
}

/// The bottom tabs of every panel. Every signed-in role works from the bottom bar; there are no
/// menu or profile buttons at the top of the screen.
class PanelTabs {
  PanelTabs._();

  static const consumer = [
    TabSpec(Icons.home_rounded, 'Home', RoutePaths.home),
    TabSpec(Icons.search_rounded, 'Explore', RoutePaths.search),
    TabSpec(Icons.leaderboard_rounded, 'Ranking', RoutePaths.leaderboard),
    TabSpec(Icons.person_rounded, 'Account', RoutePaths.account),
  ];

  static const agent = [
    TabSpec(Icons.dashboard_rounded, 'Home', RoutePaths.agentDashboard),
    TabSpec(Icons.apartment_rounded, 'Listings', RoutePaths.agentListings),
    TabSpec(Icons.notifications_active_rounded, 'Requests', RoutePaths.agentOwnerRequests),
    TabSpec(Icons.person_search_rounded, 'Leads', RoutePaths.agentBuyerLeads),
    TabSpec(Icons.grid_view_rounded, 'More', RoutePaths.agentMore),
  ];

  static const buyer = [
    TabSpec(Icons.dashboard_rounded, 'Dashboard', RoutePaths.buyerDashboard),
    TabSpec(Icons.shopping_cart_rounded, 'Cart', RoutePaths.buyerCart),
    TabSpec(Icons.payments_rounded, 'Payments', RoutePaths.buyerPayments),
    TabSpec(Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  static const investor = [
    TabSpec(Icons.dashboard_rounded, 'Dashboard', RoutePaths.investorDashboard),
    TabSpec(Icons.folder_rounded, 'Documents', RoutePaths.investorDocuments),
    TabSpec(Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  static const owner = [
    TabSpec(Icons.fact_check_rounded, 'My status', RoutePaths.ownerStatus),
    TabSpec(Icons.add_home_work_rounded, 'List property', RoutePaths.ownerStart),
    TabSpec(Icons.home_rounded, 'Home', RoutePaths.home),
  ];

  /// Screens that ARE a bottom tab: they show no back arrow in their app bar.
  static final Set<String> rootPaths = {
    for (final tabs in [consumer, agent, buyer, investor, owner])
      for (final t in tabs) t.path,
  };
}
