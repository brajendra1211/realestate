import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/widgets/call_whatsapp_row.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/property_code.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../services/agent_work_service.dart';

/// A partner searches other partners' properties for their buyer. One credit opens a property: its address, and the
/// name, code and number of the partner who has it.
class AgentFindScreen extends StatefulWidget {
  const AgentFindScreen({super.key});

  @override
  State<AgentFindScreen> createState() => _AgentFindScreenState();
}

class _AgentFindScreenState extends State<AgentFindScreen> {
  late final AgentWorkService _service = AgentWorkService(ApiClient.instance.dio);
  final _query = TextEditingController();
  String? _listingType;
  late Future<PartnerSearch> _future = _load();
  String? _busyId;

  Future<PartnerSearch> _load() => _service.searchProperties(q: _query.text.trim(), listingType: _listingType);

  void _search() => setState(() { _future = _load(); });

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  Future<void> _recharge() async {
    await context.push(RoutePaths.agentBrochures);
    if (mounted) _search();
  }

  Future<void> _open(PartnerProperty p) async {
    setState(() { _busyId = p.id; });
    try {
      await _service.openProperty(p.slug);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(workError(e))));
    } finally {
      // Also after an error: the property may be open although the answer got lost on the way.
      if (mounted) {
        setState(() { _busyId = null; });
        _search();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Search properties')),
      body: FutureBuilder<PartnerSearch>(
        future: _future,
        builder: (context, snap) {
          final d = snap.data;
          final loading = snap.connectionState != ConnectionState.done;
          return RefreshIndicator(
            onRefresh: () async => _search(),
            child: ListView(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                TextField(
                  controller: _query,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _search(),
                  decoration: InputDecoration(
                    labelText: 'Code, area, society or city',
                    suffixIcon: IconButton(icon: const Icon(Icons.search), tooltip: 'Search', onPressed: _search),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.sm,
                  children: [
                    for (final (label, type) in const [('All', null), ('For sale', 'SALE'), ('For rent', 'RENT')])
                      AppChip(label: label, selected: _listingType == type, onTap: () { _listingType = type; _search(); }),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                if (d != null) ...[_credits(d), const SizedBox(height: AppSpacing.md)],
                // A new search keeps the last answer on screen until the next one is here.
                if (d == null && loading)
                  const SizedBox(height: 240, child: BrandLoader())
                else if (snap.hasError && !loading)
                  ErrorView(message: workError(snap.error!), onRetry: _search)
                else if (d != null && d.items.isEmpty)
                  const EmptyState(icon: Icons.search, message: 'No property of another partner matches. Try the area or the city only.')
                else if (d != null)
                  for (final p in d.items) _card(p),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _credits(PartnerSearch d) => AppCard(
        // The button goes below when the phone's text is large.
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: AppSpacing.md,
          runSpacing: AppSpacing.sm,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${d.credits} credits left', style: AppTextStyles.h2),
                Text('1 credit opens 1 property. ₹${d.packPrice} for ${d.packCredits} credits.', style: AppTextStyles.caption),
              ],
            ),
            AppButton(label: 'Recharge', icon: Icons.bolt, variant: AppButtonVariant.secondary, onPressed: _recharge),
          ],
        ),
      );

  Widget _card(PartnerProperty p) {
    final partner = p.partner;
    const none = Icon(Icons.home_outlined, color: AppColors.primaryDark);
    return InfoCard(
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Container(
          width: 76,
          height: 76,
          color: AppColors.primaryLight,
          child: p.photo == null ? none : CachedNetworkImage(imageUrl: resolveMediaUrl(p.photo!), fit: BoxFit.cover, errorWidget: (_, _, _) => none),
        ),
      ),
      title: p.title,
      trailing: p.booked ? const StatusBadge(label: 'Booked', kind: BadgeKind.danger, solid: true) : null,
      facts: [
        (Icons.home_outlined, '${p.kind} · ${p.rent ? 'For rent' : 'For sale'}'),
        (Icons.payments_outlined, Formatters.price(p.price, perMonth: p.rent)),
        (Icons.location_on_outlined, p.where),
      ],
      onTap: () => context.push(RoutePaths.listingDetailPath(p.slug)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (p.propertyCode != null) Align(alignment: Alignment.centerLeft, child: PropertyCode(p.propertyCode!)),
          const SizedBox(height: AppSpacing.sm),
          if (partner == null && p.booked)
            Text('This property is already booked.', style: AppTextStyles.bodyBold.copyWith(color: AppColors.errorDark))
          else if (partner == null)
            AppButton(label: 'Open with 1 credit', icon: Icons.lock_outline, expand: true, loading: _busyId == p.id, onPressed: _busyId == null ? () => _open(p) : null)
          else ...[
            Text(partner.code == null ? partner.name : '${partner.name} (${partner.code})', style: AppTextStyles.h3),
            if (partner.shop != null) Text(partner.shop!, style: AppTextStyles.caption),
            Text(partner.phone ?? 'No number on file. Please contact the company.', style: AppTextStyles.bodyBold),
            if (p.address != null) Text(p.address!, style: AppTextStyles.body),
            if (partner.phone != null) ...[
              const SizedBox(height: AppSpacing.sm),
              CallWhatsAppRow(phone: partner.phone!, text: 'Hello, I am also a channel partner. I have a buyer for your property "${p.title}" (${p.propertyCode ?? ''}).'),
            ],
          ],
        ],
      ),
    );
  }
}
