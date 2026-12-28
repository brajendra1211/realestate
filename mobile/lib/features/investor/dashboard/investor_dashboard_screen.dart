import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/investor_ledger.dart';
import '../../../models/investor_me.dart';
import '../../../providers/customer_auth_provider.dart';
import '../../../services/investor_service.dart';
import '../../../core/theme/app_text_styles.dart';

class InvestorDashboardScreen extends StatefulWidget {
  const InvestorDashboardScreen({super.key});

  @override
  State<InvestorDashboardScreen> createState() => _InvestorDashboardScreenState();
}

class _InvestorDashboardScreenState extends State<InvestorDashboardScreen> {
  late final InvestorService _service;
  late Future<InvestorMe> _profileFuture;
  late Future<InvestorLedger> _ledgerFuture;

  @override
  void initState() {
    super.initState();
    _service = InvestorService(ApiClient.instance.dio);
    _reload();
  }

  void _reload() {
    _profileFuture = _service.getMe();
    _ledgerFuture = _service.getLedger();
  }

  Future<void> _logout() async {
    await context.read<CustomerAuthProvider>().logout();
    if (!mounted) return;
    context.go(RoutePaths.home);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<InvestorMe>(
      future: _profileFuture,
      builder: (context, profileSnapshot) {
        final profile = profileSnapshot.data;
        return BrandPage(
          onRefresh: () async {
            setState(_reload);
            try {
              await _profileFuture;
            } catch (_) {} // shown below
          },
          actions: [
            IconButton(icon: const Icon(Icons.folder_outlined), tooltip: 'Documents', onPressed: () => context.push(RoutePaths.investorDocuments)),
            IconButton(icon: const Icon(Icons.logout), tooltip: 'Log out', onPressed: _logout),
          ],
          header: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Referral partner', style: AppTextStyles.h1.copyWith(color: AppColors.onNight)),
              if (profile != null) ...[
                const SizedBox(height: 2),
                Text(
                  profile.investorCode != null ? 'Code ${profile.investorCode}' : 'Registration fee pending. Contact your channel partner.',
                  style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                ),
                const SizedBox(height: AppSpacing.md),
                FutureBuilder<InvestorLedger>(
                  future: _ledgerFuture,
                  builder: (context, ledger) => NightStats([
                    (Icons.account_balance_wallet_outlined, Formatters.price(profile.totalInvested), 'Active capital'),
                    (Icons.trending_up, Formatters.price(ledger.data?.totalProfit ?? 0), 'Total profit'),
                    (Icons.badge_outlined, profile.referringAgent.agentCode ?? profile.referringAgent.shopName ?? '—', 'Your channel partner'),
                  ]),
                ),
              ],
            ],
          ),
          children: [
            if (profile == null)
              profileSnapshot.connectionState != ConnectionState.done
                  ? const BrandLoader()
                  : ErrorView(
                      message: profileSnapshot.error is ApiException ? errorMessageFor(profileSnapshot.error as ApiException) : 'Something went wrong.',
                      onRetry: () => setState(_reload),
                    )
            else ...[
                if (profile.expiresAt != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    decoration: BoxDecoration(
                      color: AppColors.warning.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(color: AppColors.warning.withValues(alpha: 0.2)),
                    ),
                    child: Text(
                      'Registration valid until ${Formatters.date(profile.expiresAt!)}',
                      style: AppTextStyles.caption.copyWith(color: AppColors.warningDark),
                    ),
                  ),
                ],
                const SizedBox(height: AppSpacing.xl),
                _SectionLabel('Date-wise profit ledger'),
                const SizedBox(height: AppSpacing.sm),
                FutureBuilder<InvestorLedger>(
                  future: _ledgerFuture,
                  builder: (context, ledgerSnapshot) {
                    if (ledgerSnapshot.connectionState != ConnectionState.done) {
                      return const Padding(
                        padding: EdgeInsets.symmetric(vertical: AppSpacing.lg),
                        child: const BrandLoader(),
                      );
                    }
                    if (ledgerSnapshot.hasError) {
                      return const EmptyState(message: 'Couldn\'t load your ledger.');
                    }
                    final entries = ledgerSnapshot.data!.entries;
                    if (entries.isEmpty) {
                      return const EmptyState(
                        message: 'No profit credited yet.',
                        icon: Icons.receipt_long_outlined,
                      );
                    }
                    return _CardList(
                      children: entries
                          .map((e) => _LedgerRow(entry: e))
                          .toList(),
                    );
                  },
                ),
                const SizedBox(height: AppSpacing.xl),
                _SectionLabel('Deal profit distributions'),
                const SizedBox(height: 2),
                Text(
                  'Full split for each deal cycle — your share plus the partner, expense '
                  'and company lines.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: AppSpacing.sm),
                FutureBuilder<InvestorLedger>(
                  future: _ledgerFuture,
                  builder: (context, ledgerSnapshot) {
                    if (ledgerSnapshot.connectionState != ConnectionState.done) {
                      return const SizedBox.shrink();
                    }
                    final distributions = ledgerSnapshot.data?.distributions ?? [];
                    if (distributions.isEmpty) {
                      return const EmptyState(message: 'No deal cycles yet.');
                    }
                    return _CardList(
                      children:
                          distributions.map((d) => _DistributionRow(distribution: d)).toList(),
                    );
                  },
                ),
            ],
          ],
        );
      },
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: AppTextStyles.h3.copyWith(fontWeight: FontWeight.w600, color: AppColors.textPrimary),
    );
  }
}

class _CardList extends StatelessWidget {
  const _CardList({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(height: 1, color: AppColors.border),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _LedgerRow extends StatelessWidget {
  const _LedgerRow({required this.entry});
  final InvestorLedgerEntry entry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(entry.note ?? '—', style: Theme.of(context).textTheme.bodyMedium),
                Text(
                  [
                    Formatters.date(entry.createdAt),
                    if (entry.customerTransactionRef != null) 'Txn ${entry.customerTransactionRef}',
                    if (entry.holdDurationDays != null) 'held ${entry.holdDurationDays} days',
                  ].join(' · '),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          Text(
            Formatters.price(entry.amount),
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

class _DistributionRow extends StatelessWidget {
  const _DistributionRow({required this.distribution});
  final ProfitDistribution distribution;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  Formatters.date(distribution.distributedAt),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                Text('Total profit: ${Formatters.price(distribution.totalProfit)}'),
                Text(distribution.paymentModeLabel, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
          ),
          Text(
            Formatters.price(distribution.investorShare),
            style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primary),
          ),
        ],
      ),
    );
  }
}
