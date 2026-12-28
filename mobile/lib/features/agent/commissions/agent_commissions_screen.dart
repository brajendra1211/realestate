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
import '../../../models/commission_entry.dart';
import '../../../services/agent_commissions_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/theme/app_text_styles.dart';

class AgentCommissionsScreen extends StatefulWidget {
  const AgentCommissionsScreen({super.key});

  @override
  State<AgentCommissionsScreen> createState() => _AgentCommissionsScreenState();
}

class _AgentCommissionsScreenState extends State<AgentCommissionsScreen> {
  late final AgentCommissionsService _service;
  late Future<CommissionsData> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentCommissionsService(ApiClient.instance.dio);
    _future = _service.getCommissions();
  }

  String _typeLabel(String type) => type
      .split('_')
      .map((w) => w.isEmpty ? w : '${w[0]}${w.substring(1).toLowerCase()}')
      .join(' ');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Commissions')),
      body: FutureBuilder<CommissionsData>(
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
              onRetry: () => setState(() { _future = _service.getCommissions(); }),
            );
          }

          final data = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              NightPanel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Total earned',
                      style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      Formatters.price(data.grandTotal),
                      style: AppTextStyles.display.copyWith(fontWeight: FontWeight.w700, color: AppColors.onNight),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: data.totals.entries
                    .where((e) => e.value > 0)
                    .map((e) => Container(
                          padding:
                              const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: AppSpacing.sm),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(AppRadius.pill),
                            boxShadow: AppColors.cardShadow,
                          ),
                          child: Text(
                            '${_typeLabel(e.key)}: ${Formatters.price(e.value)}',
                            style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600, color: AppColors.textSecondary),
                          ),
                        ))
                    .toList(),
              ),
              const SizedBox(height: AppSpacing.lg),
              Text('History', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
              if (data.entries.isEmpty)
                const EmptyState(
                  message: 'No commission entries yet.',
                  icon: Icons.account_balance_wallet_outlined,
                )
              else
                ...data.entries.map((entry) => InfoCard(
                      icon: Icons.payments_outlined,
                      color: AppColors.successDark,
                      title: _typeLabel(entry.type),
                      trailing: Text(Formatters.price(entry.amount), style: AppTextStyles.h3.copyWith(color: AppColors.successDark)),
                      facts: [(null, entry.note)],
                    )),
            ],
          );
        },
      ),
    );
  }
}
