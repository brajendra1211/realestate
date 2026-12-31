import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/widgets/my_plan_cards.dart';
import 'partner_changes_card.dart';
import '../prospects/prospect_board.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/menu_section.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/agent_profile.dart';
import '../../../providers/agent_auth_provider.dart';
import '../../../services/agent_service.dart';
import '../../../core/theme/app_text_styles.dart';

class AgentDashboardScreen extends StatefulWidget {
  const AgentDashboardScreen({super.key});

  @override
  State<AgentDashboardScreen> createState() => _AgentDashboardScreenState();
}

class _AgentDashboardScreenState extends State<AgentDashboardScreen> {
  late final AgentService _service;
  late Future<AgentProfile> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentService(ApiClient.instance.dio);
    _future = _service.me();
    planChanged.addListener(_reload);
  }

  @override
  void dispose() {
    planChanged.removeListener(_reload);
    super.dispose();
  }

  void _reload() => setState(() { _future = _service.me(); });

  BadgeKind _statusKind(String status) => switch (status) {
        'APPROVED' => BadgeKind.success,
        'REJECTED' => BadgeKind.danger,
        _ => BadgeKind.warning,
      };

  @override
  Widget build(BuildContext context) {
    final agentAuth = context.watch<AgentAuthProvider>();

    return FutureBuilder<AgentProfile>(
      future: _future,
      builder: (context, snapshot) {
        final profile = snapshot.data;
        return BrandPage(
          onRefresh: () async {
            planChanged.value++; // reloads this screen and the plan card on it
            try {
              await _future;
            } catch (_) {} // shown below
          },
          actions: [
            IconButton(icon: const Icon(Icons.qr_code_2_rounded), tooltip: 'Shop QR code', onPressed: () => context.push(RoutePaths.agentShopQr)),
            IconButton(icon: const Icon(Icons.settings_outlined), tooltip: 'Settings', onPressed: () => context.push(RoutePaths.agentSettings)),
          ],
          header: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      profile?.shopName ?? agentAuth.name ?? 'Channel Partner',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.h1.copyWith(color: AppColors.onNight),
                    ),
                  ),
                  if (profile != null) StatusBadge(label: profile.status, kind: _statusKind(profile.status), solid: true),
                ],
              ),
              if (profile != null) ...[
                const SizedBox(height: 2),
                Text(profile.agentCode ?? 'Channel Partner code pending approval', style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted)),
                const SizedBox(height: AppSpacing.md),
                NightStats([
                  (Icons.account_balance_wallet_outlined, Formatters.price(profile.walletBalance), 'Wallet'),
                  (Icons.star_rounded, profile.ratingAvg.toStringAsFixed(1), 'Rating'),
                  (Icons.workspace_premium_outlined, profile.primeStatus ? 'Yes' : 'No', 'Prime'),
                ]),
              ],
            ],
          ),
          children: [
            if (profile == null)
              snapshot.connectionState != ConnectionState.done
                  ? const BrandLoader()
                  : ErrorView(
                      message: snapshot.error is ApiException ? errorMessageFor(snapshot.error as ApiException) : 'Something went wrong.',
                      onRetry: _reload,
                    )
            else ...[
              const MyPlanCards(),
              const PartnerChangesCard(),
              if (!profile.canCreateListings) ...[_setup(profile), const SizedBox(height: AppSpacing.s12)],
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: _work(Icons.notifications_active_outlined, 'Owner requests', 'Verify homes, earn your share', RoutePaths.agentOwnerRequests),
                    ),
                    const SizedBox(width: AppSpacing.s12),
                    Expanded(
                      child: _work(Icons.person_search_outlined, 'Buyer leads', 'Buyers waiting to see a home', RoutePaths.agentBuyerLeads),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.s12),
              const MenuSection(title: "Today's work", items: [
                (Icons.search, 'Search properties', RoutePaths.agentFind),
                (Icons.receipt_long_outlined, 'Requirement board', RoutePaths.agentRequirementBoard),
                (Icons.flag_outlined, 'Daily task', RoutePaths.agentTasks),
                (Icons.add_home_work_outlined, 'Sell or rent out myself', RoutePaths.agentSelfListings),
                (Icons.apartment_outlined, 'My listings', RoutePaths.agentListings),
                (Icons.event_available_outlined, 'Appointments', RoutePaths.agentAppointments),
              ]),
              const MenuSection(title: 'Money and growth', items: [
                (Icons.account_balance_wallet_outlined, 'Commissions', RoutePaths.agentCommissions),
                (Icons.payments_outlined, 'Earnings', RoutePaths.agentPayouts),
                (Icons.groups_outlined, 'Referral partners', RoutePaths.agentInvestors),
                (Icons.qr_code_2_rounded, 'Shop QR code', RoutePaths.agentShopQr),
              ]),
              const SizedBox(height: AppSpacing.sm),
              Text('Leads and invites', style: AppTextStyles.h2),
              const SizedBox(height: AppSpacing.sm),
              ProspectBoard(compact: true, onSeeAll: () => context.push(RoutePaths.agentProspects)),
              const SizedBox(height: AppSpacing.md),
              NightPanel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('My shop QR code', style: AppTextStyles.h2.copyWith(color: AppColors.onNight)),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      'Buyers scan it to see your shop and listings. Copy the link or download the standee.',
                      style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    AppButton(label: 'Open my QR code', icon: Icons.qr_code_2_rounded, onPressed: () => context.push(RoutePaths.agentShopQr)),
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }

  Widget _work(IconData icon, String title, String note, String path) => AppCard(
        onTap: () => context.go(path),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 28, color: AppColors.primaryDark),
            const SizedBox(height: AppSpacing.sm),
            Text(title, style: AppTextStyles.h3),
            Text(note, style: AppTextStyles.caption),
          ],
        ),
      );

  Widget _setup(AgentProfile profile) => AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Complete your setup', style: AppTextStyles.h3),
            const SizedBox(height: AppSpacing.xs),
            Text(
              profile.statusReason != null
                  ? profile.statusReason!
                  : profile.status != 'APPROVED'
                  ? 'Upload your documents and choose a plan. Pay to get approved instantly, or wait for admin approval (24-48 hours).'
                  : 'Pay for your plan to activate your Channel Partner code and create listings.',
              style: AppTextStyles.caption,
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: profile.documents.isEmpty ? 'Upload documents (KYC)' : 'Documents (${profile.documents.length} uploaded)',
              icon: Icons.upload_file_outlined,
              variant: AppButtonVariant.secondary,
              expand: true,
              onPressed: () => context.push(RoutePaths.agentDocuments),
            ),
            const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: 'Choose plan & pay',
              icon: Icons.workspace_premium_outlined,
              expand: true,
              onPressed: () => context.push(RoutePaths.agentSubscription),
            ),
          ],
        ),
      );
}
