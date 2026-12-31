import 'dart:async';

import 'package:flutter/material.dart';
import '../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_client.dart';
import '../../core/payments/razorpay_checkout.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/brand_page.dart';
import '../../core/widgets/error_view.dart';
import '../../core/widgets/journey.dart';
import '../../core/widgets/change_partner_dialog.dart';
import '../../core/widgets/property_code.dart';
import '../../core/widgets/share_link_sheet.dart';
import '../../core/widgets/empty_state.dart';
import '../../core/widgets/my_plan_cards.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/owner_service.dart';
import '../../core/theme/app_text_styles.dart';
import 'owner_profile_card.dart';

/// "My property": the owner's requests and where each one stands.
class OwnerStatusScreen extends StatefulWidget {
  const OwnerStatusScreen({super.key});

  @override
  State<OwnerStatusScreen> createState() => _OwnerStatusScreenState();
}

class _OwnerStatusScreenState extends State<OwnerStatusScreen> {
  late final OwnerService _service = OwnerService(ApiClient.instance.dio);
  List<OwnerRequest>? _list;
  Object? _error;
  String? _changing;
  Timer? _ticker;
  Timer? _poller;
  String? _buzzing;
  String? _paying;
  OwnerPlan _plan = const OwnerPlan(id: 'BASIC', price: 249);

  @override
  void initState() {
    super.initState();
    _load();
    // Drives the "buzz again in Ns" countdown (only while one is running).
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && (_list ?? const []).any((r) => _buzzWait(r) > 0)) setState(() {});
    });
    // Picks up "a partner accepted" / "verified" without the owner pulling to refresh. The list is swapped in place:
    // no spinner, so the screen does not flash or jump.
    _poller = Timer.periodic(const Duration(seconds: 6), (_) {
      if (mounted && _paying == null) _load();
    });
    _service.plans().then((p) {
      if (mounted && p.isNotEmpty) setState(() { _plan = p.first; });
    }).catchError((_) {});
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _poller?.cancel();
    super.dispose();
  }

  int _buzzWait(OwnerRequest r) {
    final at = r.lastBuzzAt;
    if (at == null) return 0;
    final left = at.add(const Duration(seconds: 60)).difference(DateTime.now()).inSeconds + 1;
    return left < 0 ? 0 : left;
  }

  Future<void> _buzz(OwnerRequest r) async {
    setState(() { _buzzing = r.id; });
    try {
      final n = await _service.rebuzz(r.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(n > 0 ? 'Buzzer sent to $n partner${n == 1 ? '' : 's'}.' : 'Buzzer sent. No partner is in range yet; we will keep widening the search.')));
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ownerErrorMessage(e))));
    } finally {
      if (mounted) setState(() { _buzzing = null; });
    }
  }

  Widget _ringButton(OwnerRequest r, String label) {
    final wait = _buzzWait(r);
    return AppButton(
      label: wait > 0 ? 'Buzz again in ${wait}s' : label,
      icon: Icons.notifications_active_outlined,
      expand: true,
      loading: _buzzing == r.id,
      onPressed: (_buzzing != null || wait > 0) ? null : () => _buzz(r),
    );
  }

  Future<void> _load() async {
    try {
      final list = await _service.myRequests();
      if (mounted) setState(() { _list = list; _error = null; });
    } catch (e) {
      // A failed refresh keeps what is on screen.
      if (mounted && _list == null) setState(() { _error = e; });
    }
  }

  Future<void> _refresh() => _load();

  Future<void> _changePartner(OwnerRequest r) async {
    final reason = await askChangePartnerReason(context);
    if (reason == null || !mounted) return;
    setState(() { _changing = r.id; });
    try {
      await _service.changePartner(r.id, reason);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Done. We are finding another partner for you.')));
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ownerErrorMessage(e))));
    } finally {
      if (mounted) setState(() { _changing = null; });
    }
  }

  static const _steps = ['Request sent', 'Partner accepted', 'Verified', 'Paid & live'];

  int _stepIndex(OwnerRequest r) {
    switch (r.status) {
      case 'SEARCHING':
        return 0;
      case 'ACCEPTED':
      case 'LINK_SENT':
        return 1;
      case 'AWAITING_PAYMENT':
        return 2;
      case 'SUBMITTED':
        return 3;
      default:
        return 0;
    }
  }

  Future<void> _pay(OwnerRequest r) async {
    final auth = context.read<CustomerAuthProvider>();
    setState(() { _paying = r.id; });
    try {
      final order = await _service.startPayment(r.id, r.statusToken, _plan.id);
      final paid = await openRazorpayCheckout(
        keyId: order.keyId,
        orderId: order.orderId,
        amountPaise: order.orderAmount,
        description: 'Property listing fee',
        name: auth.name ?? '',
        phone: auth.phone ?? '',
        email: auth.email ?? '',
      );
      if (paid == null) return;
      await _service.verifyPayment(
        requestId: r.id,
        statusToken: r.statusToken,
        orderId: paid.orderId,
        paymentId: paid.paymentId,
        signature: paid.signature,
      );
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(r.purpose == 'SELL' ? 'Payment received. Our team will check and list your property.' : 'Payment received. Your property is live.')));
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ownerErrorMessage(e))));
    } finally {
      if (mounted) setState(() { _paying = null; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = _list;
    return BrandPage(
      onRefresh: _refresh,
      actions: [
        IconButton(
          tooltip: 'Log out',
          icon: const Icon(Icons.logout),
          onPressed: () async {
            await context.read<CustomerAuthProvider>().logout();
            if (context.mounted) context.go(RoutePaths.home);
          },
        ),
      ],
      header: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('My property', style: AppTextStyles.h1.copyWith(color: AppColors.onNight)),
          const SizedBox(height: AppSpacing.xs),
          Text('Every property you listed, who is on it and what is next.', style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted)),
          const SizedBox(height: AppSpacing.md),
          AppButton(label: 'List another', icon: Icons.add, onPressed: () => context.push(RoutePaths.ownerStart)),
        ],
      ),
      children: [
        if (list != null) ...[
          for (final r in list) Padding(padding: const EdgeInsets.only(bottom: AppSpacing.s12), child: _card(r)),
          if (list.isEmpty) const EmptyState(icon: Icons.home_work_outlined, message: 'No property yet. List your property to get started.'),
          const OwnerProfileCard(),
        ] else if (_error != null)
          ErrorView(message: ownerErrorMessage(_error!), onRetry: _load)
        else
          const BrandLoader(),
      ],
    );
  }

  Widget _card(OwnerRequest r) {
    final t = Theme.of(context).textTheme;
    final idx = _stepIndex(r);
    final sell = r.purpose == 'SELL';
    return AppCard(
      key: ValueKey(r.id),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (r.title != null) ...[JourneyPhoto(r.image), const SizedBox(width: AppSpacing.s12)],
              Expanded(
                child: Text(
                  r.title ?? r.listingTitle ?? [r.locality, r.city].where((e) => e != null && e.isNotEmpty).join(', '),
                  style: t.titleMedium,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.pill)),
                child: Text(sell ? 'Sell' : 'Rent out', style: t.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(r.statusLabel, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w800, color: AppColors.primary)),
          const SizedBox(height: AppSpacing.sm),
          if (r.propertyCode case final code?) ...[PropertyCode(code), const SizedBox(height: AppSpacing.sm)],
          if (r.details.isNotEmpty) ...[
            JourneyDetails(r.details),
            const SizedBox(height: AppSpacing.s12),
            JourneyPartnerBox(r.partner, none: r.status == 'SUBMITTED' || r.status == 'ADMIN_DESK' ? 'Our team is handling this one.' : 'Not assigned yet.'),
            const SizedBox(height: AppSpacing.sm),
            JourneySteps(r.steps),
            const SizedBox(height: AppSpacing.s12),
          ],
          if (r.payState != null) ...[
            PayStateTag(r.payState!),
            for (final line in r.payLines)
              Padding(padding: const EdgeInsets.only(top: AppSpacing.xs), child: Text(line, style: t.bodySmall)),
            const SizedBox(height: AppSpacing.md),
          ],
          if (r.status == 'PENDING_PAYMENT') ...[
            const Text('Ring the buzzer: a partner visits and verifies your property first. You pay only after that.'),
            const SizedBox(height: AppSpacing.md),
            _ringButton(r, 'Ring buzzer'),
          ] else if (r.status == 'CANCELLED') ...[
            const Text('This request was closed. Tap "List another" to start again.'),
          ] else if (r.status == 'DETAILS_PENDING') ...[
            const Text('Payment received. Add your property details so a partner can verify it.'),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'Add property details', icon: Icons.edit_note, expand: true, onPressed: () => context.push(RoutePaths.ownerDetailsPath(r.formToken))),
          ] else if (r.status == 'ADMIN_DESK') ...[
            const Text('Our team will call you and take your property details and documents.'),
          ] else if (r.status == 'SEARCHING') ...[
            if (r.steps.isEmpty) _notice(Icons.notifications_active, r.note ?? 'Ringing ${r.buzzRadiusKm == 1 ? 'the partner whose QR code you scanned' : r.buzzRadiusKm >= 9999 ? 'all partners' : 'partners${r.buzzRadiusKm > 0 ? ' within ${r.buzzRadiusKm} km' : ' near you'}'}. We widen the search every minute until one accepts.'),
          ] else if (r.status == 'ACCEPTED' || r.status == 'LINK_SENT') ...[
            if (r.steps.isEmpty) _notice(
              Icons.verified,
              r.partnerName != null
                  ? '${r.partnerName} accepted. They will call you, visit the property, add all the details and ask you for an OTP. Keep your phone nearby.'
                  : 'A partner accepted and will visit you soon. They add all the details and ask you for an OTP.',
            ),
          ] else if (r.status == 'AWAITING_PAYMENT') ...[
            if (r.steps.isEmpty) _notice(Icons.verified, r.purpose == 'SELL' ? 'Your property is verified. Pay the listing fee; our team then lists it.' : 'Your property is verified. Pay the listing fee to take it live for 30 days.'),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Pay ₹${_plan.price}${r.purpose == 'SELL' ? '' : ' and go live'}',
              icon: Icons.lock_outline,
              expand: true,
              loading: _paying == r.id,
              onPressed: _paying != null ? null : () => _pay(r),
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Share payment link',
              icon: Icons.send_outlined,
              variant: AppButtonVariant.secondary,
              expand: true,
              onPressed: () => showShareLinkSheet(
                context,
                message: 'Please pay the listing fee for my property (${[r.locality, r.city].where((e) => e != null && e.isNotEmpty).join(', ')}) here:',
                path: '/pay/${r.id}?k=${r.statusToken}',
              ),
            ),
          ] else if (r.status == 'SUBMITTED') ...[
            Text(r.listingSlug != null ? 'Your property is verified and live.' : 'Payment received. Our team is checking your property and will list it.'),
            if (r.listingSlug != null) ...[
              const SizedBox(height: AppSpacing.sm),
              if (r.details.isEmpty) Row(
                children: [
                  const Icon(Icons.visibility_outlined, size: 20, color: AppColors.primary),
                  const SizedBox(width: AppSpacing.sm),
                  Text('${r.views}', style: t.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                  const SizedBox(width: AppSpacing.sm),
                  Text(r.views == 1 ? 'person has viewed this property' : 'people have viewed this property', style: t.bodySmall),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              AppButton(
                label: 'View my listing',
                variant: AppButtonVariant.secondary,
                expand: true,
                onPressed: () => context.push(RoutePaths.listingDetailPath(r.listingSlug!)),
              ),
            ],
          ],
          if (r.status == 'SEARCHING') ...[
            const SizedBox(height: AppSpacing.md),
            _ringButton(r, 'Ring buzzer'),
            if (r.steps.isEmpty && r.buzzCount > 0)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text('Buzzed ${r.buzzCount} time${r.buzzCount == 1 ? '' : 's'} so far. Free until a partner accepts.', style: t.bodySmall),
              ),
          ],
          // A partner is on it: no more buzzer, just call them.
          if (r.partnerPhone != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Call ${r.partnerName ?? 'partner'}',
              icon: Icons.call_outlined,
              variant: AppButtonVariant.secondary,
              expand: true,
              onPressed: () => launchUrl(Uri(scheme: 'tel', path: r.partnerPhone)),
            ),
            // Before the property is verified the owner may ask for another partner (a reason is needed).
            if (r.status == 'ACCEPTED' || r.status == 'LINK_SENT') ...[
              const SizedBox(height: AppSpacing.sm),
              AppButton(
                label: 'Change partner',
                icon: Icons.person_search_outlined,
                variant: AppButtonVariant.secondary,
                expand: true,
                loading: _changing == r.id,
                onPressed: _changing != null ? null : () => _changePartner(r),
              ),
            ],
          ],
          if (r.steps.isEmpty && r.status != 'CANCELLED' && r.status != 'PENDING_PAYMENT' && r.status != 'ADMIN_DESK' && r.status != 'DETAILS_PENDING') ...[
            const SizedBox(height: AppSpacing.md),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var i = 0; i < _steps.length; i++)
                  Expanded(
                    child: Column(
                      children: [
                        Container(
                          height: 6,
                          margin: const EdgeInsets.symmetric(horizontal: 2),
                          decoration: BoxDecoration(
                            color: i <= idx ? AppColors.primary : AppColors.border,
                            borderRadius: BorderRadius.circular(3),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(_steps[i], textAlign: TextAlign.center, style: AppTextStyles.small),
                      ],
                    ),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _notice(IconData icon, String text) {
    final t = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm + 2),
      decoration: BoxDecoration(color: AppColors.warning.withValues(alpha: 0.10), borderRadius: BorderRadius.circular(AppRadius.sm)),
      child: Row(
        children: [
          Icon(icon, size: 20, color: AppColors.warning),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: Text(text, style: t.bodySmall?.copyWith(fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}
