import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/media.dart';
import '../../../models/agent_shop.dart';
import '../../../models/public_listing.dart';
import '../../../services/agent_shop_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_spacing.dart';

class AgentShopScreen extends StatefulWidget {
  const AgentShopScreen({super.key, required this.agentCode});

  final String agentCode;

  @override
  State<AgentShopScreen> createState() => _AgentShopScreenState();
}

class _AgentShopScreenState extends State<AgentShopScreen> {
  late final AgentShopService _service;
  late Future<AgentShopResponse> _future;
  String _filterType = 'ALL'; // 'ALL', 'RENT', 'SALE'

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
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: BackAppBar(
        title: Text(
          'Channel Partner Shop (${widget.agentCode})',
          style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w700),
        ),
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
            return const Center(child: CircularProgressIndicator(color: AppColors.primary));
          }

          if (snapshot.hasError) {
            final message = snapshot.error is ApiException
                ? errorMessageFor(snapshot.error as ApiException)
                : snapshot.error.toString();
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.error_outline_rounded, color: AppColors.error, size: 48),
                    const SizedBox(height: AppSpacing.s12),
                    Text(message, textAlign: TextAlign.center),
                    const SizedBox(height: AppSpacing.md),
                    ElevatedButton(onPressed: _reload, child: const Text('Retry')),
                  ],
                ),
              ),
            );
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
              if (!data.isUnlocked)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                    child: Container(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.warning.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        border: Border.all(color: AppColors.warning),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.lock_rounded, color: AppColors.warning, size: 24),
                          const SizedBox(width: AppSpacing.s12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Access Locked (₹50 Required)',
                                  style: AppTextStyles.body.copyWith(fontWeight: FontWeight.bold, color: AppColors.warningDark),
                                ),
                                Text(
                                  'Complete ₹50 payment to view channel partner phone & direct addresses.',
                                  style: AppTextStyles.caption.copyWith(color: AppColors.warningDark),
                                ),
                              ],
                            ),
                          ),
                          TextButton(
                            onPressed: () => context.push(RoutePaths.qrScanner),
                            style: TextButton.styleFrom(
                              backgroundColor: AppColors.textPrimary,
                              foregroundColor: AppColors.surface,
                            ),
                            child: const Text('Pay ₹50'),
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
                      _FilterChip(
                        label: 'All',
                        selected: _filterType == 'ALL',
                        onSelected: () => setState(() { _filterType = 'ALL'; }),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      _FilterChip(
                        label: 'Rent',
                        selected: _filterType == 'RENT',
                        onSelected: () => setState(() { _filterType = 'RENT'; }),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      _FilterChip(
                        label: 'Sale',
                        selected: _filterType == 'SALE',
                        onSelected: () => setState(() { _filterType = 'SALE'; }),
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
                  sliver: SliverList(
                    delegate: SliverChildBuilderDelegate(
                      (context, index) {
                        final listing = filtered[index];
                        return _AgentPropertyCard(
                          listing: listing,
                          isUnlocked: data.isUnlocked,
                          agentName: agent.name,
                          onTap: () => context.push(RoutePaths.listingDetailPath(listing.slug)),
                        );
                      },
                      childCount: filtered.length,
                    ),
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
    return Container(
      padding: const EdgeInsets.all(AppSpacing.s20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(color: AppColors.border),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.04),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Avatar
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: AppColors.textPrimary,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                ),
                alignment: Alignment.center,
                child: agent.logoUrl != null
                    ? ClipRRect(
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        child: CachedNetworkImage(
                          imageUrl: agent.logoUrl!,
                          fit: BoxFit.cover,
                          width: 60,
                          height: 60,
                        ),
                      )
                    : Text(
                        agent.name.isNotEmpty ? agent.name[0].toUpperCase() : 'A',
                        style: AppTextStyles.display.copyWith(fontWeight: FontWeight.bold, color: AppColors.surface),
                      ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                          decoration: BoxDecoration(
                            color: AppColors.success.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: AppColors.success),
                          ),
                          child: Text(
                            'Verified Partner',
                            style: AppTextStyles.small.copyWith(fontWeight: FontWeight.bold, color: AppColors.successDark),
                          ),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Text(
                          agent.agentCode,
                          style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w700, color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      agent.shopName ?? agent.name,
                      style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                    ),
                    if (agent.shopName != null)
                      Text(
                        'Managed by ${agent.name}',
                        style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
                      ),
                    const SizedBox(height: AppSpacing.xs),
                    Row(
                      children: [
                        const Icon(Icons.star_rounded, color: AppColors.warning, size: 16),
                        const SizedBox(width: 2),
                        Text(
                          agent.ratingAvg?.toStringAsFixed(1) ?? '5.0',
                          style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold),
                        ),
                        if (agent.yearsExperience != null) ...[
                          const SizedBox(width: AppSpacing.s12),
                          Text(
                            '•  ${agent.yearsExperience}+ yrs exp',
                            style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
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
                Icon(Icons.location_on_outlined, size: 16, color: AppColors.textSecondary),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    agent.shopAddress ?? agent.city ?? 'NCR',
                    style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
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
                child: ElevatedButton.icon(
                  onPressed: isUnlocked
                      ? () {
                          // Launch phone call
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text('Calling: ${agent.phone}')),
                          );
                        }
                      : null,
                  icon: const Icon(Icons.call_rounded, size: 16),
                  label: Text(
                    isUnlocked ? 'Call ${agent.phone}' : 'Call (Locked)',
                    style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.textPrimary,
                    foregroundColor: AppColors.surface,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
                    padding: const EdgeInsets.symmetric(vertical: AppSpacing.s12),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: isUnlocked
                      ? () {
                          // Launch WhatsApp
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text('WhatsApp: ${agent.whatsappNumber ?? agent.phone}')),
                          );
                        }
                      : null,
                  icon: const Icon(Icons.chat_rounded, size: 16),
                  label: Text(
                    isUnlocked ? 'WhatsApp' : 'WhatsApp (Locked)',
                    style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.success,
                    foregroundColor: AppColors.surface,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
                    padding: const EdgeInsets.symmetric(vertical: AppSpacing.s12),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _AgentPropertyCard extends StatelessWidget {
  const _AgentPropertyCard({
    required this.listing,
    required this.isUnlocked,
    required this.agentName,
    required this.onTap,
  });

  final PublicListingSummary listing;
  final bool isUnlocked;
  final String agentName;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isRent = listing.listingType.toUpperCase() == 'RENT';
    final photo = listing.coverImageUrl.isNotEmpty
        ? resolveMediaUrl(listing.coverImageUrl)
        : 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800';

    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(AppRadius.xl),
          border: Border.all(color: AppColors.border),
          boxShadow: [
            BoxShadow(
              color: AppColors.textPrimary.withValues(alpha: 0.03),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Image with tag & price
            ClipRRect(
              borderRadius: const BorderRadius.vertical(top: Radius.circular(AppRadius.xl)),
              child: Stack(
                children: [
                  AspectRatio(
                    aspectRatio: 16 / 9,
                    child: CachedNetworkImage(
                      imageUrl: photo,
                      fit: BoxFit.cover,
                      errorWidget: (_, _, _) => Container(color: AppColors.border),
                    ),
                  ),
                  Positioned(
                    top: 10,
                    left: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: AppSpacing.xs),
                      decoration: BoxDecoration(
                        color: isRent ? AppColors.primaryDark : AppColors.primary,
                        borderRadius: BorderRadius.circular(AppRadius.xl),
                      ),
                      child: Text(
                        isRent ? 'For Rent' : 'For Sale',
                        style: AppTextStyles.small.copyWith(color: AppColors.surface, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 10,
                    right: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: 5),
                      decoration: BoxDecoration(
                        color: AppColors.textPrimary.withValues(alpha: 0.75),
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                      child: Text(
                        Formatters.price(listing.price, perMonth: isRent),
                        style: AppTextStyles.body.copyWith(color: AppColors.surface, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Specs and Address
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    listing.title,
                    style: AppTextStyles.body.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Row(
                    children: [
                      Icon(Icons.location_on_outlined, size: 16, color: AppColors.textSecondary),
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(
                        child: Text(
                          isUnlocked
                              ? '${listing.locality ?? ''}, ${listing.city}'
                              : '${listing.locality ?? 'Verified Sector'}, ${listing.city} (Exact Address Locked)',
                          style: AppTextStyles.caption.copyWith(color: isUnlocked ? AppColors.textSecondary : AppColors.warningDark, fontWeight: isUnlocked ? FontWeight.normal : FontWeight.w600),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.s12),
                  Row(
                    children: [
                      if (listing.bedrooms != null) ...[
                        _SpecTag(icon: Icons.bed_outlined, text: '${listing.bedrooms} BHK'),
                        const SizedBox(width: AppSpacing.sm),
                      ],
                      if (listing.bathrooms != null) ...[
                        _SpecTag(icon: Icons.shower_outlined, text: '${listing.bathrooms} Bath'),
                        const SizedBox(width: AppSpacing.sm),
                      ],
                      if (listing.areaSqft != null) ...[
                        _SpecTag(icon: Icons.square_foot_rounded, text: '${listing.areaSqft} sqft'),
                      ],
                      const Spacer(),
                      Text(
                        'View Details →',
                        style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold, color: AppColors.primaryDark),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onSelected,
  });

  final String label;
  final bool selected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onSelected,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? AppColors.textPrimary : AppColors.border,
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: Text(
          label,
          style: AppTextStyles.small.copyWith(fontWeight: FontWeight.bold, color: selected ? AppColors.surface : AppColors.textPrimary),
        ),
      ),
    );
  }
}

class _SpecTag extends StatelessWidget {
  const _SpecTag({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.sm),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: AppColors.textSecondary),
          const SizedBox(width: 3),
          Text(
            text,
            style: AppTextStyles.small.copyWith(color: AppColors.textPrimary),
          ),
        ],
      ),
    );
  }
}
