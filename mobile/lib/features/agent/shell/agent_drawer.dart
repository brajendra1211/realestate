import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../providers/agent_auth_provider.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_spacing.dart';

class _Item {
  const _Item(this.icon, this.label, this.path, {this.push = false});
  final IconData icon;
  final String label;
  final String path;
  final bool push; // opens outside the shell (has its own back button)
}

class _Group {
  const _Group(this.title, this.items);
  final String? title;
  final List<_Item> items;
}

const _groups = [
  _Group(null, [_Item(Icons.dashboard_outlined, 'Dashboard', RoutePaths.agentDashboard)]),
  _Group('Work', [
    _Item(Icons.notifications_active_outlined, 'Owner Requests', RoutePaths.agentOwnerRequests),
    _Item(Icons.person_search_outlined, 'Buyer Leads', RoutePaths.agentBuyerLeads),
    _Item(Icons.radar_outlined, 'Dispatch', RoutePaths.agentDispatch),
    _Item(Icons.home_work_outlined, 'My Listings', RoutePaths.agentListings),
    _Item(Icons.star_outline_rounded, 'Direct Customer Listings', RoutePaths.agentGoldListings),
    _Item(Icons.event_outlined, 'Appointments', RoutePaths.agentAppointments),
    _Item(Icons.place_outlined, 'Site Visits', RoutePaths.agentVisits),
    _Item(Icons.cell_tower_outlined, 'B2B Broadcast', RoutePaths.agentBroadcast),
    _Item(Icons.article_outlined, 'Daily Digest', RoutePaths.agentDigest),
    _Item(Icons.travel_explore_outlined, 'Customer Requirements', RoutePaths.agentRequirements),
    _Item(Icons.apartment_outlined, 'Office Visits', RoutePaths.agentOfficeVisits),
    _Item(Icons.description_outlined, 'Brochure Maker', RoutePaths.agentBrochures),
  ]),
  _Group('Money', [
    _Item(Icons.account_balance_wallet_outlined, 'Earnings & Payouts', RoutePaths.agentPayouts),
    _Item(Icons.receipt_long_outlined, 'Commissions', RoutePaths.agentCommissions),
    _Item(Icons.workspace_premium_outlined, 'Subscription', RoutePaths.agentSubscription),
  ]),
  _Group('My network', [
    _Item(Icons.groups_outlined, 'Referral Partners', RoutePaths.agentInvestors),
    _Item(Icons.handshake_outlined, 'B2B Deals', RoutePaths.agentDeals),
  ]),
  _Group('Performance', [
    _Item(Icons.flag_outlined, '60-Day Cycle', RoutePaths.agentCycle),
    _Item(Icons.star_half_rounded, 'Ratings', RoutePaths.agentRatings),
    _Item(Icons.qr_code_2_rounded, 'Shop QR Code', RoutePaths.agentShopQr),
  ]),
  _Group('Account', [
    _Item(Icons.person_outline, 'Profile & KYC', RoutePaths.agentProfile),
    _Item(Icons.folder_open_outlined, 'Documents', RoutePaths.agentDocuments),
    _Item(Icons.settings_outlined, 'Settings', RoutePaths.agentSettings),
    _Item(Icons.support_agent_outlined, 'Support & disputes', RoutePaths.support, push: true),
  ]),
];

/// Every route reachable from the sidebar (used by the shell to know when to show the menu button).
final Set<String> agentSidebarPaths = {
  for (final g in _groups)
    for (final i in g.items)
      if (!i.push) i.path,
};

/// Light sidebar for the partner app: brand, signed-in partner, every module in one grouped list.
class AgentDrawer extends StatelessWidget {
  const AgentDrawer({super.key, required this.location});
  final String location;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AgentAuthProvider>();
    final name = auth.name ?? 'Channel Partner';
    final t = Theme.of(context).textTheme;

    return Drawer(
      backgroundColor: AppColors.surface,
      surfaceTintColor: Colors.transparent,
      width: 304,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.s20, AppSpacing.s20, AppSpacing.s20, AppSpacing.md),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(colors: [AppColors.primary, AppColors.primary]),
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      boxShadow: [BoxShadow(color: AppColors.primary.withValues(alpha: 0.35), blurRadius: 14)],
                    ),
                    child: Text('p', style: AppTextStyles.h1.copyWith(color: AppColors.surface, fontWeight: FontWeight.w700)),
                  ),
                  const SizedBox(width: AppSpacing.s12),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('pronesto.', style: t.headlineMedium?.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w700)),
                      Row(
                        children: [
                          Container(width: 6, height: 6, decoration: const BoxDecoration(color: AppColors.success, shape: BoxShape.circle)),
                          const SizedBox(width: 5),
                          Text('CHANNEL PARTNER', style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w800, letterSpacing: 1.4, color: AppColors.primaryDark)),
                        ],
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(AppSpacing.s12, AppSpacing.s12, AppSpacing.s12, AppSpacing.s12),
                children: [
                  for (final g in _groups) ...[
                    if (g.title != null)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(AppSpacing.s12, AppSpacing.md, AppSpacing.s12, AppSpacing.sm),
                        child: Text(
                          g.title!.toUpperCase(),
                          style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w800, letterSpacing: 1.6, color: AppColors.textSecondary),
                        ),
                      ),
                    for (final i in g.items) _tile(context, i),
                  ],
                ],
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.s12),
              child: Container(
                padding: const EdgeInsets.fromLTRB(AppSpacing.s12, AppSpacing.s12, AppSpacing.sm, AppSpacing.s12),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  border: Border.all(color: AppColors.primary.withValues(alpha: 0.2)),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 38,
                      height: 38,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(colors: [AppColors.warning, AppColors.warning]),
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                      child: Text(name.characters.first.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                    ),
                    const SizedBox(width: AppSpacing.s12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                          Text('● Channel Partner', style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w700, color: AppColors.success)),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: () async {
                        final router = GoRouter.of(context);
                        Navigator.of(context).pop();
                        await auth.logout();
                        router.go(RoutePaths.home);
                      },
                      child: Text('Log out', style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w800, color: AppColors.error)),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tile(BuildContext context, _Item item) {
    final path = location.split('?').first;
    final active = !item.push && (path == item.path || path.startsWith('${item.path}/'));
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 1.5),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.md),
          onTap: () {
            final router = GoRouter.of(context);
            Navigator.of(context).pop();
            if (item.push) {
              router.push(item.path);
            } else {
              router.go(item.path);
            }
          },
          child: Ink(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: 11),
            decoration: active
                ? BoxDecoration(
                    gradient: const LinearGradient(colors: [AppColors.primaryLight, AppColors.primaryLight, AppColors.primaryLight]),
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    border: Border.all(color: AppColors.primaryNeon.withValues(alpha: 0.7)),
                    boxShadow: [BoxShadow(color: AppColors.primary.withValues(alpha: 0.25), blurRadius: 14)],
                  )
                : null,
            child: Row(
              children: [
                Icon(item.icon, size: 20, color: active ? AppColors.primary : AppColors.textMuted),
                const SizedBox(width: AppSpacing.s12),
                Expanded(
                  child: Text(
                    item.label,
                    style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w700, color: active ? AppColors.primaryDark : AppColors.textSecondary),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
