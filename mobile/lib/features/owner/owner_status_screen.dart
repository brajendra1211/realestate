import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_client.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/empty_state.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/owner_service.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/theme/app_text_styles.dart';

/// "My property": the owner's requests and where each one stands.
class OwnerStatusScreen extends StatefulWidget {
  const OwnerStatusScreen({super.key});

  @override
  State<OwnerStatusScreen> createState() => _OwnerStatusScreenState();
}

class _OwnerStatusScreenState extends State<OwnerStatusScreen> {
  late final OwnerService _service = OwnerService(ApiClient.instance.dio);
  late Future<List<OwnerRequest>> _future = _service.myRequests();
  Timer? _ticker;
  String? _buzzing;

  @override
  void initState() {
    super.initState();
    // Drives the "buzz again in Ns" countdown.
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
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
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(n > 0 ? 'Buzzer sent to $n partner${n == 1 ? '' : 's'} near you.' : 'Buzzer sent. No partner is in range yet; we will keep widening the search.')));
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ownerErrorMessage(e))));
    } finally {
      if (mounted) setState(() { _buzzing = null; });
    }
  }

  Future<void> _refresh() async {
    setState(() { _future = _service.myRequests(); });
    await _future;
  }

  static const _steps = ['Paid', 'Details added', 'Partner assigned', 'Verified & live'];

  int _stepIndex(OwnerRequest r) {
    switch (r.status) {
      case 'PENDING_PAYMENT':
        return -1;
      case 'DETAILS_PENDING':
        return 0;
      case 'SEARCHING':
        return 1;
      case 'ACCEPTED':
      case 'LINK_SENT':
        return 2;
      case 'SUBMITTED':
        return 3;
      default:
        return 0;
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
        child: FutureBuilder<List<OwnerRequest>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) {
              return ListView(children: [
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.screenH),
                  child: Text(ownerErrorMessage(snap.error!), textAlign: TextAlign.center),
                ),
              ]);
            }
            final list = snap.data ?? [];
            if (list.isEmpty) {
              return ListView(children: const [
                SizedBox(height: 80),
                EmptyState(icon: Icons.home_work_outlined, message: "No property yet. List your property to get started."),
              ]);
            }
            return ListView.separated(
              padding: const EdgeInsets.all(AppSpacing.md),
              itemCount: list.length,
              separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
              itemBuilder: (_, i) => _card(list[i]),
            );
          },
        ),
      ),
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
                child: Text('${sell ? 'Sell' : 'Rent'} · ${r.planName} ₹${r.amount}', style: t.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(r.statusLabel, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w800, color: AppColors.primary)),
          const SizedBox(height: AppSpacing.sm),
          if (r.status == 'DETAILS_PENDING') ...[
            const Text('Payment received. Add your property details so a partner can verify it.'),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'Add property details', icon: Icons.edit_note, expand: true, onPressed: () => context.push(RoutePaths.ownerDetailsPath(r.formToken))),
          ] else if (sell) ...[
            const Text('Our team will call you and take your property details and documents.'),
          ] else if (r.status == 'SUBMITTED') ...[
            const Text('Your property is verified and live.'),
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
                onPressed: () => context.push(RoutePaths.listingDetailPath(r.listingSlug!)),
              ),
            ],
          ] else ...[
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm + 2),
              decoration: BoxDecoration(color: AppColors.warning.withValues(alpha: 0.10), borderRadius: BorderRadius.circular(AppRadius.sm)),
              child: Row(
                children: [
                  const Icon(Icons.hourglass_top, size: 20, color: AppColors.warning),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      r.status == 'ACCEPTED' && r.partnerName != null
                          ? 'In process. ${r.partnerName} will visit and verify within 48 hours. Keep your phone nearby, they will ask for an OTP.'
                          : 'In process. A partner will verify your property within 48 hours.',
                      style: t.bodySmall?.copyWith(fontWeight: FontWeight.w600),
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (!sell && r.status == 'SEARCHING') ...[
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: _buzzWait(r) > 0 ? 'Buzz again in ${_buzzWait(r)}s' : 'Buzz nearby partners now',
              icon: Icons.notifications_active_outlined,
              expand: true,
              loading: _buzzing == r.id,
              onPressed: (_buzzing != null || _buzzWait(r) > 0) ? null : () => _buzz(r),
            ),
            if (r.buzzCount > 0)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text('Buzzed ${r.buzzCount} time${r.buzzCount == 1 ? '' : 's'} so far. Free until a partner accepts.', style: t.bodySmall),
              ),
          ],
          if (!sell && r.status != 'PENDING_PAYMENT') ...[
            const SizedBox(height: AppSpacing.md),
            Row(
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
}
