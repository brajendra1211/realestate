import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/error_messages.dart';
import '../../../models/agent_shop.dart';
import '../../../providers/agent_auth_provider.dart';
import '../../../services/agent_shop_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/brand_page.dart';
import '../search/widgets/listing_card.dart';
import '../../../core/widgets/app_avatar.dart';
import '../../../core/widgets/status_badge.dart';

class AgentShopScreen extends StatefulWidget {
  const AgentShopScreen({super.key, required this.agentCode, this.choice});

  final String agentCode;

  /// 'buy' or 'rent' picked after the scan: opens on those properties.
  final String? choice;

  @override
  State<AgentShopScreen> createState() => _AgentShopScreenState();
}

class _AgentShopScreenState extends State<AgentShopScreen> {
  late final AgentShopService _service;
  late Future<AgentShopResponse> _future;
  late String _filterType = switch (widget.choice) { 'buy' => 'SALE', 'rent' => 'RENT', _ => 'ALL' };

  @override
  void initState() {
    super.initState();
    _service = AgentShopService(ApiClient.instance.dio);
    _future = _service.getAgentShop(widget.agentCode);
  }

  void _reload() {
    setState(() {
      _future = _service.getAgentShop(widget.agentCode);
    });
  }

  @override
  Widget build(BuildContext context) {
    // Another partner does not pay for a shop, only for the property their buyer likes.
    final partner = context.select<AgentAuthProvider, bool>((a) => a.isLoggedIn);
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: BackAppBar(
        title: const Text('Partner shop'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _reload,
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: FutureBuilder<AgentShopResponse>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const BrandLoader();
          }

          if (snapshot.hasError) {
            final message = snapshot.error is ApiException
                ? errorMessageFor(snapshot.error as ApiException)
                : snapshot.error.toString();
            return ErrorView(message: message, onRetry: _reload);
          }

          final data = snapshot.data!;
          final agent = data.agent;
          final allListings = data.listings;

          final filtered = allListings.where((l) {
            if (_filterType == 'RENT') return l.listingType.toUpperCase() == 'RENT';
            if (_filterType == 'SALE') return l.listingType.toUpperCase() == 'SALE';
            return true;
          }).toList();

          return CustomScrollView(
            slivers: [
              // --- SECTION 1 (TOP): AGENT DETAILS CARD ---
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.md, AppSpacing.md, AppSpacing.sm),
                  child: _AgentHeaderCard(agent: agent, isUnlocked: data.isUnlocked),
                ),
              ),

              // --- SECTION 2 (MIDDLE): UNLOCKED STATUS / PAYWALL BANNER ---
              if (!data.isUnlocked && partner)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                    child: Text('Does your buyer like one of these properties? Open it to get its full address and this partner\'s number.', style: AppTextStyles.body),
                  ),
                )
              else if (!data.isUnlocked)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                    child: Container(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.primaryLight,
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.lock_rounded, color: AppColors.primary, size: 24),
                          const SizedBox(width: AppSpacing.s12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Pay ₹${data.unlockAmount} once',
                                  style: AppTextStyles.body.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                                ),
                                Text(
                                  'Opens phone numbers and exact addresses here, in every partner shop and on every property. ${agent.name} is then your channel partner.',
                                  style: AppTextStyles.caption,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          AppButton(
                            label: 'Pay ₹${data.unlockAmount}',
                            onPressed: () => context.push(RoutePaths.shopPayPath(widget.agentCode, widget.choice)),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              // --- SECTION 3: FILTER TABS & COUNT ---
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.s12, AppSpacing.md, AppSpacing.sm),
                  child: Row(
                    children: [
                      Text(
                        'Properties (${filtered.length})',
                        style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                      ),
                      const Spacer(),
                      AppChip(
                        label: 'All',
                        selected: _filterType == 'ALL',
                        onTap: () => setState(() { _filterType = 'ALL'; }),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      AppChip(
                        label: 'Rent',
                        selected: _filterType == 'RENT',
                        onTap: () => setState(() { _filterType = 'RENT'; }),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      AppChip(
                        label: 'Sale',
                        selected: _filterType == 'SALE',
                        onTap: () => setState(() { _filterType = 'SALE'; }),
                      ),
                    ],
                  ),
                ),
              ),

              // --- SECTION 4 (BOTTOM): LIST OF PROPERTIES ---
              if (filtered.isEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.xxl),
                    child: Center(
                      child: Text(
                        'No properties available under this filter.',
                        style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
                      ),
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, AppSpacing.xl),
                    sliver: SliverList.builder(
                    itemCount: filtered.length,
                    itemBuilder: (context, index) {
                      final l = filtered[index];
                      final tag = 'shop-${l.id}';
                      return Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.md),
                        child: ListingCard(
                          listing: l,
                          photoTag: tag,
                          onTap: () => context.push(RoutePaths.listingDetailPath(l.slug, shop: data.isUnlocked || partner ? null : widget.agentCode), extra: (tag: tag, url: l.coverImageUrl)),
                        ),
                      );
                    },
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _AgentHeaderCard extends StatelessWidget {
  const _AgentHeaderCard({required this.agent, required this.isUnlocked});

  final AgentShopDetail agent;
  final bool isUnlocked;

  @override
  Widget build(BuildContext context) {
    return NightPanel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Avatar
              AppAvatar(name: agent.name, imageUrl: agent.logoUrl, size: 60),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const StatusBadge(label: 'Verified partner', kind: BadgeKind.success, solid: true),
                        const SizedBox(width: AppSpacing.sm),
                        Text(
                          agent.agentCode,
                          style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w700, color: AppColors.onNightMuted),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      agent.shopName ?? agent.name,
                      style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w800, color: AppColors.onNight),
                    ),
                    if (agent.shopName != null)
                      Text(
                        'Managed by ${agent.name}',
                        style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                      ),
                    const SizedBox(height: AppSpacing.xs),
                    Row(
                      children: [
                        const Icon(Icons.star_rounded, color: AppColors.warning, size: 16),
                        const SizedBox(width: 2),
                        Text(
                          agent.ratingAvg?.toStringAsFixed(1) ?? '5.0',
                          style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold, color: AppColors.onNight),
                        ),
                        if (agent.yearsExperience != null) ...[
                          const SizedBox(width: AppSpacing.s12),
                          Text(
                            '•  ${agent.yearsExperience}+ yrs exp',
                            style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),

          const SizedBox(height: AppSpacing.md),
          if (agent.shopAddress != null || agent.city != null) ...[
            Row(
              children: [
                Icon(Icons.location_on_outlined, size: 16, color: AppColors.onNightMuted),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    agent.shopAddress ?? agent.city ?? 'NCR',
                    style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
          ],

          // Direct Call & WhatsApp Contact Buttons
          Row(
            children: [
              Expanded(
                child: AppButton(
                  label: 'Call',
                  icon: isUnlocked ? Icons.call_rounded : Icons.lock_rounded,
                  onPressed: isUnlocked ? () => launchUrl(Uri(scheme: 'tel', path: agent.phone)) : null,
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: AppButton(
                  label: 'WhatsApp',
                  icon: isUnlocked ? Icons.chat_rounded : Icons.lock_rounded,
                  variant: AppButtonVariant.secondary,
                  onPressed: isUnlocked
                      ? () {
                          final digits = (agent.whatsappNumber ?? agent.phone).replaceAll(RegExp(r'\D'), '');
                          launchUrl(
                            Uri.parse('https://wa.me/${digits.length == 10 ? '91$digits' : digits}'),
                            mode: LaunchMode.externalApplication,
                          );
                        }
                      : null,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
