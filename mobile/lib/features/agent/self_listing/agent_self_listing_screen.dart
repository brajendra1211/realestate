import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/payments/razorpay_checkout.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/property_code.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../services/agent_work_service.dart' show workError;
import '../../../services/self_listing_service.dart';
import '../listings/agent_listing_form_screen.dart';
import '../../../core/widgets/app_card.dart';

/// Pays the listing fee of one of the partner's listings (new, or a renewal). True once it is paid.
Future<bool> payForListing(SelfListingService service, String listingId) async {
  final o = await service.order(listingId);
  final paid = await openRazorpayCheckout(keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, description: 'Listing fee: ${o.title}');
  if (paid == null) return false;
  await service.confirm(listingId, paid.orderId, paid.paymentId, paid.signature);
  return true;
}

/// "Self Property Sell & Rent Out": the partner lists any property themselves (no owner, no OTP) and pays the
/// listing fee; the property is live as soon as the payment goes through.
class AgentSelfListingScreen extends StatefulWidget {
  const AgentSelfListingScreen({super.key});

  @override
  State<AgentSelfListingScreen> createState() => _AgentSelfListingScreenState();
}

class _AgentSelfListingScreenState extends State<AgentSelfListingScreen> {
  final _service = SelfListingService(ApiClient.instance.dio);
  List<SelfListing>? _rows;
  List<SelfListingPlan> _plans = const [];
  String? _error;
  String? _payingId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final (rows, plans) = await _service.load();
      if (mounted) setState(() { _rows = rows; _plans = plans; _error = null; });
    } catch (e) {
      if (mounted) setState(() { _error = workError(e); });
    }
  }

  Future<void> _new() async {
    final id = await Navigator.of(context).push<String>(
      MaterialPageRoute(builder: (_) => AgentListingFormScreen(plan: _plans.first)),
    );
    await _load();
    if (id != null && mounted) {
      final l = _rows?.where((r) => r.id == id).firstOrNull;
      if (l != null) await _pay(l);
    }
  }

  Future<void> _pay(SelfListing l) async {
    setState(() { _payingId = l.id; _error = null; });
    try {
      final paid = await payForListing(_service, l.id);
      if (paid && mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Paid. Your property is live!')));
      await _load();
    } catch (e) {
      if (mounted) setState(() { _error = e is String ? e : workError(e); });
    } finally {
      if (mounted) setState(() { _payingId = null; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: BackAppBar(title: const Text('Self Property Sell & Rent Out')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Text(
              'List any property yourself, for sale or for rent. No owner and no OTP needed: pay ${_plans.isEmpty ? 'the listing fee' : Formatters.price(_plans.first.price)} and the property is live for 30 days.',
              style: t.bodySmall,
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'List a property', icon: Icons.add, expand: true, onPressed: _plans.isEmpty ? null : _new),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.sm),
                child: Text(_error!, style: t.bodySmall?.copyWith(color: AppColors.error)),
              ),
            const SizedBox(height: AppSpacing.md),
            if (_rows == null && _error == null)
              const Center(child: Padding(padding: EdgeInsets.all(AppSpacing.lg), child: CircularProgressIndicator()))
            else if ((_rows ?? const []).isEmpty)
              Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Text('No self listings yet. Your own Sell and Rent Out properties appear here.', textAlign: TextAlign.center, style: t.bodySmall),
              )
            else
              for (final l in _rows!)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: AppCard(
                    padding: const EdgeInsets.all(AppSpacing.s12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(l.title, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                        const SizedBox(height: 2),
                        Text(
                          '${l.listingType == 'SALE' ? 'Sell' : 'Rent Out'} · ${Formatters.price(l.price)}${l.listingType == 'RENT' ? '/month' : ''}${l.where.isNotEmpty ? ' · ${l.where}' : ''}',
                          style: t.bodySmall,
                        ),
                        Text(
                          'Listing fee ${Formatters.price(l.listingFee)}'
                          '${l.status == null && l.paid && l.liveUntil != null ? ' · live till ${l.liveUntil!.day}/${l.liveUntil!.month}/${l.liveUntil!.year}' : ''}',
                          style: t.bodySmall,
                        ),
                        if (l.status != null) ...[
                          const SizedBox(height: AppSpacing.sm),
                          StatusBadge(label: l.status!.label, kind: BadgeKind.ofTone(l.status!.tone)),
                          const SizedBox(height: AppSpacing.xs),
                          Text(l.status!.reason, style: AppTextStyles.caption),
                        ],
                        if (l.propertyCode case final code?) ...[const SizedBox(height: AppSpacing.sm), PropertyCode(code)],
                        const SizedBox(height: AppSpacing.sm),
                        if (l.canPay)
                          AppButton(
                            label: l.renewable ? 'Pay & renew' : 'Pay to go live',
                            expand: true,
                            loading: _payingId == l.id,
                            onPressed: _payingId != null ? null : () => _pay(l),
                          )
                        else if (l.expired && l.status == null)
                          Text('Expired', style: t.bodySmall?.copyWith(fontWeight: FontWeight.w800))
                        else if (l.status?.tone != 'bad')
                          TextButton.icon(
                            onPressed: () => context.push(RoutePaths.listingDetailPath(l.slug)),
                            icon: const Icon(Icons.check_circle, color: AppColors.success, size: 18),
                            label: Text(l.status == null ? 'Live · View' : 'View listing'),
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
}
