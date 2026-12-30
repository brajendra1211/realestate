import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/payments/razorpay_checkout.dart';
import '../../../services/agent_work_service.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/form_section.dart';
import '../../../core/widgets/my_plan_cards.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/agent_plan.dart';
import '../../../models/agent_subscription_status.dart';
import '../../../services/agent_subscription_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_card.dart';

class AgentSubscriptionScreen extends StatefulWidget {
  const AgentSubscriptionScreen({super.key});

  @override
  State<AgentSubscriptionScreen> createState() => _AgentSubscriptionScreenState();
}

class _AgentSubscriptionScreenState extends State<AgentSubscriptionScreen> {
  late final AgentSubscriptionService _service;
  late Future<(AgentSubscriptionStatus, List<AgentPlanDefinition>)> _future;
  final _vpaController = TextEditingController();
  bool _savingMandate = false;
  bool _buying = false;

  Future<void> _buy(AgentPlanDefinition plan) async {
    setState(() { _buying = true; });
    final work = AgentWorkService(ApiClient.instance.dio);
    try {
      final status = await _service.getStatus();
      final upgrade = status.agentCode != null;
      final order = await work.planOrder(plan.id, upgrade: upgrade);
      final paid = await openRazorpayCheckout(keyId: order.keyId, orderId: order.orderId, amountPaise: order.amountPaise, description: plan.name);
      if (paid != null) {
        await work.planVerify(plan.id, upgrade: upgrade, orderId: paid.orderId, paymentId: paid.paymentId, signature: paid.signature);
        planChanged.value++;
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Plan activated.')));
          setState(_reload);
        }
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(workError(e))));
    } finally {
      if (mounted) setState(() { _buying = false; });
    }
  }

  @override
  void initState() {
    super.initState();
    _service = AgentSubscriptionService(ApiClient.instance.dio);
    _reload();
  }

  Future<(AgentSubscriptionStatus, List<AgentPlanDefinition>)> _load() async =>
      (await _service.getStatus(), await _service.getPlans());

  void _reload() {
    _future = _load();
  }

  @override
  void dispose() {
    _vpaController.dispose();
    super.dispose();
  }

  Future<void> _saveMandate() async {
    final vpa = _vpaController.text.trim();
    if (vpa.isEmpty || !vpa.contains('@')) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid UPI ID, e.g. name@upi.')),
      );
      return;
    }
    setState(() { _savingMandate = true; });
    try {
      await _service.setAutopayMandate(vpa);
      if (!mounted) return;
      setState(_reload);
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Auto-pay mandate saved.')));
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _savingMandate = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Subscription')),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () async => setState(_reload),
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          children: [
            FutureBuilder<(AgentSubscriptionStatus, List<AgentPlanDefinition>)>(
              future: _future,
              builder: (context, snapshot) {
                if (snapshot.connectionState != ConnectionState.done) {
                  return const Padding(
                    padding: EdgeInsets.symmetric(vertical: AppSpacing.xl),
                    child: BrandLoader(),
                  );
                }
                if (snapshot.hasError) {
                  final message = snapshot.error is ApiException
                      ? errorMessageFor(snapshot.error as ApiException)
                      : 'Something went wrong.';
                  return ErrorView(message: message, onRetry: () => setState(_reload));
                }
                final (status, plans) = snapshot.data!;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _StatusCard(status: status),
                    const SizedBox(height: AppSpacing.xl),
                    Text(
                      'Plan',
                      style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w600, color: AppColors.textPrimary),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    if (status.payDue)
                      for (final p in plans)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                          child: _PlanCard(plan: p, daysKept: status.daysRemaining, busy: _buying, onBuy: () => _buy(p)),
                        )
                    else
                      Text(
                        status.openEnded
                            ? 'Nothing to pay now.'
                            : 'Nothing to pay now. You can renew when ${AgentSubscriptionStatus.renewWithinDays} days or less are left.',
                        style: AppTextStyles.body,
                      ),
                  ],
                );
              },
            ),
            const SizedBox(height: AppSpacing.xl),
            FormSection(
              title: 'Auto-pay mandate',
              subtitle: "Link a UPI ID as backup so renewal doesn't lapse if your "
                  'wallet balance runs low.',
              children: [
                TextFormField(
                  controller: _vpaController,
                  decoration: const InputDecoration(
                    labelText: 'UPI ID (e.g. name@upi)',
                    prefixIcon: Icon(Icons.account_balance_outlined),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Save mandate',
              expand: true,
              loading: _savingMandate,
              onPressed: _saveMandate,
            ),
          ],
        ),
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.status});

  final AgentSubscriptionStatus status;

  @override
  Widget build(BuildContext context) {
    final openEnded = status.openEnded;
    final active = openEnded || status.daysRemaining > 0;
    return NightPanel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              StatusBadge(
                solid: active,
                label: active ? 'ACTIVE' : 'NOT ACTIVE',
                kind: active ? BadgeKind.success : BadgeKind.neutral,
              ),
              const SizedBox(width: AppSpacing.sm),
              if (status.agentCode != null)
                Text(
                  status.agentCode!,
                  style: const TextStyle(color: AppColors.onNight, fontWeight: FontWeight.w600),
                ),
            ],
          ),
          if (!active) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(
              status.currentSubscription == null
                  ? 'You have not paid for a plan yet, so you get no buzzers. Pay below to start.'
                  : 'Your plan has ended, so you get no buzzers. Pay below to start again.',
              style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          Row(
            children: [
              Expanded(
                child: _StatTile(label: 'Wallet', value: '₹${status.walletBalance}'),
              ),
              Expanded(
                child: _StatTile(label: 'Days left', value: openEnded ? 'No end date' : '${status.daysRemaining}'),
              ),
            ],
          ),
          if (status.renewalAlertActive) ...[
            const SizedBox(height: AppSpacing.md),
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: BoxDecoration(
                color: AppColors.primaryLight,
                borderRadius: BorderRadius.circular(AppRadius.sm),
              ),
              child: Text(
                'Renewing soon — top up your wallet to avoid losing visibility.',
                style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark),
              ),
            ),
          ],
          if (status.visibilityDeprioritized) ...[
            const SizedBox(height: AppSpacing.sm),
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: BoxDecoration(
                color: AppColors.error.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(AppRadius.sm),
              ),
              child: Text(
                'Your listings are currently deprioritized in search.',
                style: AppTextStyles.caption.copyWith(color: AppColors.onNight),
              ),
            ),
          ],
          if (status.autoPayActive && status.autoPayMandate != null) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(
              'Auto-pay: ${status.autoPayMandate}',
              style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(value,
            style: AppTextStyles.h2.copyWith(color: AppColors.onNight, fontWeight: FontWeight.w700)),
        Text(label, style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted)),
      ],
    );
  }
}

class _PlanCard extends StatelessWidget {
  const _PlanCard({required this.plan, required this.daysKept, required this.onBuy, required this.busy});

  final AgentPlanDefinition plan;
  final int daysKept;
  final VoidCallback onBuy;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text(plan.name, style: AppTextStyles.h3)),
              Text('₹${plan.price}', style: AppTextStyles.display.copyWith(color: AppColors.primaryDark)),
            ],
          ),
          const SizedBox(height: 2),
          Text('${plan.durationDays} days · unlimited listings', style: AppTextStyles.caption),
          if (daysKept > 0)
            Text(
              'The days you have left are added: $daysKept + ${plan.durationDays} = ${daysKept + plan.durationDays} days.',
              style: AppTextStyles.caption,
            ),
          Text('Bring a new partner and earn ₹${plan.referralAmount}', style: AppTextStyles.caption),
          const SizedBox(height: AppSpacing.md),
          AppButton(label: 'Pay ₹${plan.price}', onPressed: busy ? null : onBuy),
        ],
      ),
    );
  }
}
