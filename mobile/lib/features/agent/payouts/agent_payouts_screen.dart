import 'package:flutter/material.dart';

import '../../../core/widgets/with_amount_words.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/agent_payment_history.dart';
import '../../../services/agent_payouts_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';

class AgentPayoutsScreen extends StatefulWidget {
  const AgentPayoutsScreen({super.key});

  @override
  State<AgentPayoutsScreen> createState() => _AgentPayoutsScreenState();
}

class _AgentPayoutsScreenState extends State<AgentPayoutsScreen>
    with SingleTickerProviderStateMixin {
  late final AgentPayoutsService _service;
  late Future<AgentPaymentHistory> _future;
  late final TabController _tabController;
  bool _requesting = false;

  @override
  void initState() {
    super.initState();
    _service = AgentPayoutsService(ApiClient.instance.dio);
    _future = _service.getPaymentHistory();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  BadgeKind _statusKind(String status) => switch (status) {
        'PAID' => BadgeKind.success,
        'REJECTED' => BadgeKind.danger,
        _ => BadgeKind.warning,
      };

  Future<void> _requestPayout(int maxBalance) async {
    final amountController = TextEditingController();
    final amount = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Request Bank Withdrawal'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Available balance: ${Formatters.price(maxBalance)}',
              style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
            ),
            const SizedBox(height: AppSpacing.s12),
            WithAmountWords(controller: amountController, child: TextField(
              controller: amountController,
              keyboardType: TextInputType.number,
              autofocus: true,
              decoration: const InputDecoration(
                labelText: 'Amount (INR)',
                hintText: 'e.g. 2000',
                prefixText: '₹ ',
              ),
            )),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'TDS will be deducted automatically before admin transfer.',
              style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: AppColors.textOnPrimary,
            ),
            onPressed: () => Navigator.of(context).pop(amountController.text.trim()),
            child: const Text('Submit Request'),
          ),
        ],
      ),
    );

    final parsed = int.tryParse(amount ?? '');
    if (parsed == null || parsed <= 0 || !mounted) return;

    if (parsed > maxBalance) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Amount exceeds available wallet balance.')),
      );
      return;
    }

    setState(() { _requesting = true; });
    try {
      await _service.requestPayout(parsed);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Withdrawal request submitted successfully!'),
          backgroundColor: AppColors.success,
        ),
      );
      setState(() { _future = _service.getPaymentHistory(); });
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _requesting = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: BackAppBar(
        title: Text(
          'Earnings & Payments',
          style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w700),
        ),
        elevation: 0,
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () async => setState(() { _future = _service.getPaymentHistory(); }),
        child: FutureBuilder<AgentPaymentHistory>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator(color: AppColors.primary));
            }
            if (snapshot.hasError) {
              final message = snapshot.error is ApiException
                  ? errorMessageFor(snapshot.error as ApiException)
                  : 'Something went wrong.';
              return ErrorView(
                message: message,
                onRetry: () => setState(() { _future = _service.getPaymentHistory(); }),
              );
            }

            final data = snapshot.data!;

            return NestedScrollView(
              headerSliverBuilder: (context, _) => [
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: _buildWalletSummaryCard(data),
                  ),
                ),
                SliverPersistentHeader(
                  pinned: true,
                  delegate: _TabBarHeaderDelegate(
                    TabBar(
                      controller: _tabController,
                      labelColor: AppColors.textPrimary,
                      unselectedLabelColor: AppColors.textMuted,
                      indicatorColor: AppColors.primary,
                      indicatorWeight: 3,
                      labelStyle: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold),
                      tabs: [
                        Tab(text: 'Earnings (${data.earnings.length})'),
                        Tab(text: 'Withdrawals (${data.payouts.length})'),
                      ],
                    ),
                  ),
                ),
              ],
              body: TabBarView(
                controller: _tabController,
                children: [
                  _buildEarningsTab(data.earnings),
                  _buildWithdrawalsTab(data.payouts, data.walletBalance),
                ],
              ),
            );
          },
        ),
      ),
      floatingActionButton: FutureBuilder<AgentPaymentHistory>(
        future: _future,
        builder: (context, snapshot) {
          final balance = snapshot.data?.walletBalance ?? 0;
          return FloatingActionButton.extended(
            backgroundColor: AppColors.primary,
            foregroundColor: AppColors.textOnPrimary,
            onPressed: (_requesting || balance < 100)
                ? null
                : () => _requestPayout(balance),
            icon: const Icon(Icons.account_balance_wallet_outlined, size: 20),
            label: Text(
              'Withdraw',
              style: AppTextStyles.body.copyWith(fontWeight: FontWeight.bold),
            ),
          );
        },
      ),
    );
  }

  Widget _buildWalletSummaryCard(AgentPaymentHistory data) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.s20),
      decoration: BoxDecoration(
        gradient: AppColors.gradientPrimary,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        boxShadow: [
          BoxShadow(
            color: AppColors.primaryDark.withValues(alpha: 0.35),
            blurRadius: 24,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Available Wallet Balance',
                style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600, color: AppColors.textSecondary, letterSpacing: 0.5),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  'ACTIVE',
                  style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w800, color: AppColors.primaryLight),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            Formatters.price(data.walletBalance),
            style: AppTextStyles.display.copyWith(fontWeight: FontWeight.bold, color: AppColors.surface),
          ),
          const SizedBox(height: AppSpacing.s20),
          const Divider(color: AppColors.textSecondary, height: 1),
          const SizedBox(height: AppSpacing.md),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Lifetime Earned',
                      style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      Formatters.price(data.totalEarned),
                      style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w700, color: AppColors.primaryLight),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Total Withdrawn',
                      style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      Formatters.price(data.totalWithdrawn),
                      style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w700, color: AppColors.surface),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildEarningsTab(List<CommissionEntry> earnings) {
    if (earnings.isEmpty) {
      return const EmptyState(
        message: 'No earnings recorded yet. Unlock properties or scan QR to earn commissions!',
        icon: Icons.payments_outlined,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 80),
      itemCount: earnings.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
      itemBuilder: (context, index) {
        final item = earnings[index];
        return Card(
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.md),
            side: BorderSide(color: AppColors.border),
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                  ),
                  child: Center(
                    child: Text(
                      '+₹',
                      style: AppTextStyles.h3.copyWith(color: AppColors.successDark, fontWeight: FontWeight.bold),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.s12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.displayTitle,
                        style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w700, color: AppColors.textPrimary),
                      ),
                      if (item.note != null && item.note!.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          item.note!,
                          style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        '${item.createdAt.day}/${item.createdAt.month}/${item.createdAt.year}',
                        style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                ),
                Text(
                  '+${Formatters.price(item.amount)}',
                  style: AppTextStyles.body.copyWith(fontWeight: FontWeight.w800, color: AppColors.successDark),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildWithdrawalsTab(List<dynamic> payouts, int walletBalance) {
    if (payouts.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.account_balance_outlined, size: 48, color: AppColors.textMuted),
              const SizedBox(height: AppSpacing.s12),
              Text(
                'No withdrawal requests yet.',
                style: AppTextStyles.body.copyWith(color: AppColors.textSecondary),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                'Wallet balance: ${Formatters.price(walletBalance)}',
                style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 80),
      itemCount: payouts.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
      itemBuilder: (context, index) {
        final payout = payouts[index];
        return Card(
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.md),
            side: BorderSide(color: AppColors.border),
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            Formatters.price(payout.netAmount),
                            style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          StatusBadge(
                            label: payout.status,
                            kind: _statusKind(payout.status),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        'Gross ${Formatters.price(payout.grossAmount)} · TDS ${Formatters.price(payout.tdsAmount)}',
                        style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Requested: ${payout.requestedAt.day}/${payout.requestedAt.month}/${payout.requestedAt.year}',
                        style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TabBarHeaderDelegate extends SliverPersistentHeaderDelegate {
  _TabBarHeaderDelegate(this._tabBar);

  final TabBar _tabBar;

  @override
  double get minExtent => _tabBar.preferredSize.height;
  @override
  double get maxExtent => _tabBar.preferredSize.height;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) {
    return Container(
      color: AppColors.background,
      child: _tabBar,
    );
  }

  @override
  bool shouldRebuild(covariant _TabBarHeaderDelegate oldDelegate) {
    return false;
  }
}
