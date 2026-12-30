import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/detail_rows.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../services/agent_work_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/property_code.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/theme/app_text_styles.dart';

/// Buyers who paid to see a property. The buzzer offers them first; the partner
/// calls the buyer and shares the shop link so the buyer sees all the partner's listings.
class AgentBuyerLeadsScreen extends StatefulWidget {
  const AgentBuyerLeadsScreen({super.key});

  @override
  State<AgentBuyerLeadsScreen> createState() => _AgentBuyerLeadsScreenState();
}

class _AgentBuyerLeadsScreenState extends State<AgentBuyerLeadsScreen> {
  late final AgentWorkService _service = AgentWorkService(ApiClient.instance.dio);
  late Future<BuyerLeadsData> _future = _service.buyerLeads();

  Future<void> _reload() async {
    setState(() { _future = _service.buyerLeads(); });
    await _future;
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: BackAppBar(title: const Text('Buyer leads')),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<BuyerLeadsData>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const BrandLoader();
            if (snap.hasError) {
              return ListView(children: [Padding(padding: const EdgeInsets.all(AppSpacing.lg), child: Text(workError(snap.error!), textAlign: TextAlign.center))]);
            }
            final d = snap.data!;
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.md),
              children: [
                Text(
                  'Buyers who verified their number on a property. You are buzzed first for your own listings, and for buyers within 5 km. Accept fast, call them, and send your listings link.',
                  style: t.bodySmall,
                ),
                const SizedBox(height: AppSpacing.md),
                if (d.shopLink != null)
                  NightPanel(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Your listings link', style: AppTextStyles.h3.copyWith(color: AppColors.onNight)),
                        const SizedBox(height: 2),
                        Text(d.shopLink!, style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted)),
                        const SizedBox(height: AppSpacing.sm),
                        Wrap(spacing: 8, children: [
                          AppButton(
                            label: 'Copy',
                            icon: Icons.copy,
                            variant: AppButtonVariant.secondary,
                            onPressed: () {
                              Clipboard.setData(ClipboardData(text: d.shopLink!));
                              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
                            },
                          ),
                          AppButton(
                            label: 'WhatsApp',
                            icon: Icons.chat,
                            onPressed: () => launchUrl(
                              Uri.parse('https://wa.me/?text=${Uri.encodeComponent('See all my verified listings: ${d.shopLink}')}'),
                              mode: LaunchMode.externalApplication,
                            ),
                          ),
                        ]),
                      ],
                    ),
                  ),
                const SizedBox(height: AppSpacing.md),
                InfoCard(
                  icon: Icons.search,
                  title: 'Your buyer likes another partner\'s property?',
                  body: Text(
                    'Find that property and open it for ₹${d.openFee}. You get its full address, and the name and number of the partner who has it. Pay once per property.',
                    style: t.bodySmall,
                  ),
                  actions: [AppButton(label: 'Find the property', icon: Icons.search, onPressed: () => context.push(RoutePaths.search))],
                ),
                if (d.opened.isNotEmpty) ...[
                  Text('Properties you opened (${d.opened.length})', style: t.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  for (final p in d.opened)
                    InfoCard(
                      icon: Icons.home_outlined,
                      title: p.title,
                      facts: [
                        (Icons.location_on_outlined, p.where),
                        (Icons.payments_outlined, Formatters.price(p.price, perMonth: p.rent)),
                      ],
                      body: p.propertyCode == null ? null : PropertyCode(p.propertyCode!),
                      onTap: () => context.push(RoutePaths.listingDetailPath(p.slug)),
                    ),
                ],
                const SizedBox(height: AppSpacing.lg),
                Text('Waiting for a partner (${d.waiting.length})', style: t.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                if (d.waiting.isEmpty)
                  const EmptyState(icon: Icons.person_search, message: 'No buyers waiting. When a buyer verifies their number on a property you get a buzzer.')
                else
                  for (final w in d.waiting)
                    InfoCard(
                      icon: Icons.person_search,
                      title: '${w.fromOwner ? 'The owner is ringing' : w.primary ? 'A buyer wants your listing' : 'A buyer near you wants a property'}: ${w.title}',
                      facts: [
                        if (w.changing) (Icons.info_outline, 'This buyer is changing their channel partner'),
                        (Icons.home_outlined, w.kind.isNotEmpty ? w.kind : w.summary),
                        if (w.where.isNotEmpty) (Icons.location_on_outlined, w.where + (w.distanceKm != null ? ' · ${w.distanceKm} km away' : '')),
                        if (w.price != null) (Icons.payments_outlined, Formatters.price(w.price!)),
                        (Icons.info_outline, w.listedByLabel),
                        if (w.createdAt != null) (Icons.event_outlined, 'Asked ${Formatters.dateTime(w.createdAt!)}'),
                        (Icons.lock_outline, 'Name and number open after you accept'),
                      ],
                      actions: [
                        AppButton(
                          label: 'Accept',
                          icon: Icons.check,
                          onPressed: () async {
                            try {
                              await _service.acceptBuyer(w.id);
                              await _reload();
                            } catch (e) {
                              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(workError(e))));
                              await _reload();
                            }
                          },
                        ),
                      ],
                    ),
                const SizedBox(height: AppSpacing.lg),
                Text('Your buyers (${d.accepted.length})', style: t.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                if (d.accepted.isEmpty)
                  const EmptyState(icon: Icons.groups_outlined, message: 'No buyers accepted yet.')
                else
                  for (final b in d.accepted) _BuyerCard(b, shopLink: d.shopLink),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Everything the partner may know about a buyer they accepted.
class _BuyerCard extends StatelessWidget {
  const _BuyerCard(this.buyer, {required this.shopLink});

  final BuyerLead buyer;
  final String? shopLink;

  Future<void> _whatsApp() {
    final digits = buyer.buyerWhatsapp!.replaceAll(RegExp(r'\D'), '');
    final text = 'Hello ${buyer.buyerName}, I am your property partner.${buyer.byQr ? '' : ' You asked about "${buyer.propertyTitle}".'}'
        '${shopLink == null ? '' : ' See all my verified listings: $shopLink'}';
    return launchUrl(
      Uri.parse('https://wa.me/${digits.length == 10 ? '91$digits' : digits}?text=${Uri.encodeComponent(text)}'),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    final b = buyer;
    return InfoCard(
      icon: Icons.person_outline,
      title: b.buyerName,
      trailing: StatusBadge(label: b.fromOwner ? 'Owner' : 'Buyer', kind: BadgeKind.neutral),
      facts: [
        (Icons.call_outlined, b.buyerPhone),
        if (b.buyerWhatsapp != b.buyerPhone) (Icons.chat_outlined, 'WhatsApp ${b.buyerWhatsapp}'),
      ],
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _property(context),
          const SizedBox(height: AppSpacing.s12),
          DetailRows(b.rows),
          if (b.needs.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Container(
              padding: const EdgeInsets.all(AppSpacing.s12),
              decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(AppRadius.md)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('What this buyer needs', style: AppTextStyles.bodyBold),
                  const SizedBox(height: AppSpacing.sm),
                  DetailRows(b.needs),
                ],
              ),
            ),
          ],
        ],
      ),
      actions: [
        if (b.buyerPhone != null)
          AppButton(label: 'Call', icon: Icons.call, onPressed: () => launchUrl(Uri.parse('tel:${b.buyerPhone}'))),
        if (b.buyerWhatsapp != null)
          AppButton(label: 'Message', icon: Icons.chat, variant: AppButtonVariant.secondary, onPressed: _whatsApp),
      ],
    );
  }

  /// The property they asked about; a tap opens it when it has a page.
  Widget _property(BuildContext context) {
    final b = buyer;
    const noPhoto = ColoredBox(color: AppColors.primaryLight, child: Icon(Icons.home_outlined, color: AppColors.primaryDark));
    return Material(
      color: Colors.transparent,
      shape: RoundedRectangleBorder(side: const BorderSide(color: AppColors.border), borderRadius: BorderRadius.circular(AppRadius.md)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: b.propertySlug == null ? null : () => context.push(RoutePaths.listingDetailPath(b.propertySlug!)),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.s12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.sm),
                child: SizedBox(
                  width: 72,
                  height: 72,
                  child: b.propertyPhoto == null
                      ? noPhoto
                      : CachedNetworkImage(imageUrl: resolveMediaUrl(b.propertyPhoto!), fit: BoxFit.cover, errorWidget: (_, _, _) => noPhoto),
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (!b.byQr) Text(b.fromOwner ? 'Their property' : 'Asked about', style: AppTextStyles.small),
                    Text(b.propertyTitle, style: AppTextStyles.bodyBold),
                    if (b.propertyKind.isNotEmpty) Text(b.propertyKind, style: AppTextStyles.caption),
                    if (b.propertyPrice != null)
                      Text(
                        Formatters.price(b.propertyPrice!, perMonth: b.propertyRent),
                        style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark),
                      ),
                    if (!b.byQr) Text([b.propertyWhere, b.listedByLabel].where((t) => t.isNotEmpty).join(' · '), style: AppTextStyles.small),
                  ],
                ),
              ),
              if (b.propertySlug != null) const Icon(Icons.chevron_right, color: AppColors.textMuted),
            ],
          ),
        ),
      ),
    );
  }
}
