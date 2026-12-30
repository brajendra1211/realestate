import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/property_code.dart';

/// Everything the buyer has paid for: which property, where, the price, who the partner is and when.
/// One payment opens every listing, so this also tells the buyer they have full access.
class BuyerPaymentsScreen extends StatefulWidget {
  const BuyerPaymentsScreen({super.key});

  @override
  State<BuyerPaymentsScreen> createState() => _BuyerPaymentsScreenState();
}

class _BuyerPaymentsScreenState extends State<BuyerPaymentsScreen> {
  late Future<Map<String, dynamic>> _future = _load();

  Future<Map<String, dynamic>> _load() async {
    try {
      final res = await ApiClient.instance.dio.get('/api/buyer/payments');
      return Map<String, dynamic>.from(res.data as Map);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  String _date(String? iso) {
    final d = DateTime.tryParse(iso ?? '')?.toLocal();
    if (d == null) return '';
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return '${d.day} ${m[d.month - 1]} ${d.year}';
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: const BackAppBar(title: Text('My payments')),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () async => setState(() { _future = _load(); }),
        child: FutureBuilder<Map<String, dynamic>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const BrandLoader();
            }
            if (snap.hasError) {
              final e = snap.error;
              return ErrorView(
                message: e is ApiException ? errorMessageFor(e) : 'Could not load your payments.',
                onRetry: () => setState(() { _future = _load(); }),
              );
            }
            final d = snap.data!;
            final props = ((d['propertyUnlocks'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
            final shops = ((d['shopUnlocks'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
            final total = (d['totalSpent'] as num?)?.toInt() ?? 0;
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.md),
              children: [
                NightPanel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Total paid', style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted)),
                      Text(Formatters.price(total), style: AppTextStyles.display.copyWith(color: AppColors.onNight)),
                      if (total > 0) ...[
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          'You have full access: open any listing and see all its details, no extra payment.',
                          style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                Text('Properties unlocked (${props.length})', style: t.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                if (props.isEmpty)
                  const EmptyState(icon: Icons.lock_open_rounded, message: 'No payments yet. Unlock a property to see its address and contact.')
                else
                  for (final p in props) _propertyCard(p),
                if (shops.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.lg),
                  Text('Partner shop unlocks (${shops.length})', style: t.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  for (final s in shops)
                    InfoCard(
                      icon: Icons.storefront_outlined,
                      title: '${s['partnerName'] ?? 'Channel partner'}',
                      trailing: Text(Formatters.price((s['amount'] as num?) ?? 0), style: AppTextStyles.h3),
                      facts: [
                        (Icons.call_outlined, s['partnerPhone'] as String?),
                        (Icons.event_outlined, _date(s['createdAt'] as String?)),
                        if (s['paymentId'] != null) (Icons.receipt_long_outlined, 'Payment ID: ${s['paymentId']}'),
                      ],
                    ),
                ],
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _propertyCard(Map<String, dynamic> p) {
    final where = [p['locality'], p['city']].where((e) => e != null && '$e'.isNotEmpty).join(', ');
    final kind = [
      if (p['bedrooms'] != null) '${p['bedrooms']} BHK',
      if (p['propertyType'] != null) '${p['propertyType']}'.replaceAll('_', ' ').toLowerCase(),
      if (p['listingType'] != null) 'for ${'${p['listingType']}' == 'RENT' ? 'rent' : 'sale'}',
      if (p['areaSqft'] != null) '${p['areaSqft']} sqft',
    ].join(' · ');
    final slug = p['listingSlug'] as String?;
    return InfoCard(
      icon: Icons.home_outlined,
      title: '${p['listingTitle'] ?? 'Property'}',
      trailing: Text(Formatters.price((p['amount'] as num?) ?? 0), style: AppTextStyles.h3.copyWith(color: AppColors.successDark)),
      onTap: slug == null ? null : () => context.push(RoutePaths.listingDetailPath(slug)),
      facts: [
        (null, kind),
        (null, where),
        if (p['price'] != null) (Icons.payments_outlined, 'Price: ${Formatters.price(p['price'] as num)}'),
        (Icons.place_outlined, p['exactAddress'] as String?),
        if (p['assignedAgentName'] != null)
          (Icons.badge_outlined, 'Partner: ${p['assignedAgentName']}${p['assignedAgentPhone'] != null ? ' · ${p['assignedAgentPhone']}' : ''}'),
        (Icons.event_outlined, 'Paid on ${_date(p['createdAt'] as String?)}'),
      ],
      body: p['propertyCode'] == null ? null : PropertyCode('${p['propertyCode']}'),
      actions: [
        if (slug != null)
          AppButton(
            label: 'Open full details',
            variant: AppButtonVariant.secondary,
            onPressed: () => context.push(RoutePaths.listingDetailPath(slug)),
          ),
      ],
    );
  }
}
