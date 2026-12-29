import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/investor_profile.dart';
import '../../../services/agent_investors_service.dart';
import 'agent_investor_form_screen.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';

class AgentInvestorsScreen extends StatefulWidget {
  const AgentInvestorsScreen({super.key});

  @override
  State<AgentInvestorsScreen> createState() => _AgentInvestorsScreenState();
}

class _AgentInvestorsScreenState extends State<AgentInvestorsScreen> {
  late final AgentInvestorsService _service;
  late Future<List<InvestorProfile>> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentInvestorsService(ApiClient.instance.dio);
    _future = _service.getInvestors();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Referral Partners')),
      floatingActionButton: FloatingActionButton(
        backgroundColor: AppColors.primary,
        foregroundColor: AppColors.textOnPrimary,
        onPressed: () async {
          final added = await Navigator.of(context).push<bool>(
            MaterialPageRoute(builder: (_) => const AgentInvestorFormScreen()),
          );
          if (added == true) {
            setState(() { _future = _service.getInvestors(); });
          }
        },
        child: const Icon(Icons.person_add_outlined),
      ),
      body: RefreshIndicator(
        onRefresh: () async => setState(() { _future = _service.getInvestors(); }),
        child: FutureBuilder<List<InvestorProfile>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const BrandLoader();
            }
            if (snapshot.hasError) {
              final message = snapshot.error is ApiException
                  ? errorMessageFor(snapshot.error as ApiException)
                  : 'Something went wrong.';
              return ErrorView(
                message: message,
                onRetry: () => setState(() { _future = _service.getInvestors(); }),
              );
            }
            final investors = snapshot.data ?? [];
            if (investors.isEmpty) {
              return const EmptyState(
                message: 'No referral partners yet. Tap + to add one.',
                icon: Icons.groups_outlined,
              );
            }
            return ListView.builder(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              itemCount: investors.length,
              itemBuilder: (context, index) {
                final investor = investors[index];
                return InfoCard(
                  icon: Icons.groups_outlined,
                  title: investor.investorCode ?? 'Pending referral partner code',
                  trailing: StatusBadge(
                    label: investor.feeStatus,
                    kind: investor.feeStatus == 'PAID' ? BadgeKind.success : BadgeKind.warning,
                  ),
                  facts: [
                    (Icons.payments_outlined, 'Invested: ${Formatters.price(investor.totalInvested)}'),
                    (Icons.trending_up, '${investor.profitDistributionCount} distributions'),
                    (Icons.info_outline, investor.statusReason),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }
}
