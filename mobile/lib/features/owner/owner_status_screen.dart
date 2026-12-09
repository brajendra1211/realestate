import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/network/api_client.dart';
import '../../core/payments/razorpay_checkout.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/change_partner_dialog.dart';
import '../../core/widgets/share_link_sheet.dart';
import '../../core/widgets/empty_state.dart';
import '../../core/widgets/my_plan_cards.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/owner_service.dart';
import '../../core/widgets/back_app_bar.dart';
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
  String _payPlan = 'BASIC';
  List<OwnerPlan> _plans = const [OwnerPlan(id: 'BASIC', name: 'Basic', price: 299, months: 1), OwnerPlan(id: 'GOLD', name: 'Pro', price: 499, months: 3)];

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
      if (mounted && p.isNotEmpty) setState(() { _plans = p; });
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
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Done. We are ringing other partners for you now.')));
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
      final order = await _service.startPayment(r.id, r.statusToken, _payPlan);
      final paid = await openRazorpayCheckout(
        keyId: order.keyId,
        orderId: order.orderId,
        amountPaise: order.orderAmount,
        description: '${_plans.firstWhere((p) => p.id == _payPlan, orElse: () => _plans.first).name} listing plan',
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
    return Scaffold(
      appBar: BackAppBar(
        title: const Text('My property'),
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
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.ownerStart),
        icon: const Icon(Icons.add),
        label: const Text('List another'),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: _body(),
      ),
    );
  }

  Widget _body() {
    final list = _list;
    if (list == null && _error == null) return const Center(child: CircularProgressIndicator());
    if (list == null) {
      return ListView(children: [
        Padding(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          child: Text(ownerErrorMessage(_error!), textAlign: TextAlign.center),
        ),
      ]);
    }
    if (list.isEmpty) {
      return ListView(padding: const EdgeInsets.all(AppSpacing.md), children: const [
        OwnerProfileCard(),
        SizedBox(height: AppSpacing.xl),
        EmptyState(icon: Icons.home_work_outlined, message: "No property yet. List your property to get started."),
      ]);
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.md, AppSpacing.md, 96),
      itemCount: list.length + 1,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
      itemBuilder: (_, i) => i == 0 ? const OwnerProfileCard() : _card(list[i - 1]),
    );
  }

  Widget _card(OwnerRequest r) {
    final t = Theme.of(context).textTheme;
    final idx = _stepIndex(r);
    final sell = r.purpose == 'SELL';
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  r.listingTitle ?? [r.locality, r.city].where((e) => e != null && e.isNotEmpty).join(', '),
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
            _notice(Icons.notifications_active, 'Ringing ${r.buzzRadiusKm >= 9999 ? 'all partners' : 'partners${r.buzzRadiusKm > 0 ? ' within ${r.buzzRadiusKm} km' : ' near you'}'}. We widen the search every minute until one accepts.'),
          ] else if (r.status == 'ACCEPTED' || r.status == 'LINK_SENT') ...[
            _notice(
              Icons.verified,
              r.partnerName != null
                  ? '${r.partnerName} accepted. They will call you, visit the property, add all the details and ask you for an OTP. Keep your phone nearby.'
                  : 'A partner accepted and will visit you soon. They add all the details and ask you for an OTP.',
            ),
          ] else if (r.status == 'AWAITING_PAYMENT') ...[
            _notice(Icons.verified, r.purpose == 'SELL' ? 'Your property is verified. Pick a plan and pay; our team then lists it.' : 'Your property is verified. Pick a plan and pay to take it live.'),
            const SizedBox(height: AppSpacing.md),
            for (final p in _plans)
              RadioListTile<String>(
                dense: true,
                contentPadding: EdgeInsets.zero,
                value: p.id,
                groupValue: _payPlan,
                onChanged: _paying != null ? null : (v) => setState(() { _payPlan = v ?? 'BASIC'; }),
                title: Text('${p.name} · ₹${p.price}', style: t.titleSmall),
                subtitle: Text('Listed for ${p.months == 1 ? '30 days' : '${p.months} months'}', style: t.bodySmall),
              ),
            const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: 'Pay ₹${_plans.firstWhere((p) => p.id == _payPlan, orElse: () => _plans.first).price} ${r.purpose == 'SELL' ? '' : ' and go live'}',
              icon: Icons.lock_outline,
              expand: true,
              loading: _paying == r.id,
              onPressed: _paying != null ? null : () => _pay(r),
            ),
            const SizedBox(height: AppSpacing.sm),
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
              Row(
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
            if (r.buzzCount > 0)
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
          if (r.status != 'CANCELLED' && r.status != 'PENDING_PAYMENT' && r.status != 'ADMIN_DESK' && r.status != 'DETAILS_PENDING') ...[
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
