import 'package:flutter/material.dart';

import '../../../core/widgets/with_amount_words.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/deal.dart';
import '../../../services/agent_deals_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_card.dart';

class AgentDealDetailScreen extends StatefulWidget {
  const AgentDealDetailScreen({super.key, required this.dealId, required this.initial});

  final String dealId;
  final Deal initial;

  @override
  State<AgentDealDetailScreen> createState() => _AgentDealDetailScreenState();
}

class _AgentDealDetailScreenState extends State<AgentDealDetailScreen> {
  late final AgentDealsService _service;
  late Deal _deal;
  bool _advancing = false;

  @override
  void initState() {
    super.initState();
    _service = AgentDealsService(ApiClient.instance.dio);
    _deal = widget.initial;
  }

  int get _stageIndex => Deal.stages.indexOf(_deal.status);

  Future<void> _advanceTo(String status) async {
    int? tokenAmount;
    if (status == 'TOKEN_RECEIVED') {
      final controller = TextEditingController();
      final entered = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Token amount received'),
          content: WithAmountWords(controller: controller, child: TextField(
            controller: controller,
            keyboardType: TextInputType.number,
            autofocus: true,
            decoration: const InputDecoration(labelText: 'Amount (INR)'),
          )),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pop(controller.text.trim()),
              child: const Text('Confirm'),
            ),
          ],
        ),
      );
      if (entered == null || !mounted) return;
      tokenAmount = int.tryParse(entered);
      if (tokenAmount == null || tokenAmount <= 0) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter the token amount in rupees.')));
        return;
      }
    }
    if (status == 'CANCELLED') {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Cancel this deal?'),
          content: const Text('The other partner will be told. A cancelled deal cannot be opened again.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep it')),
            TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Cancel deal')),
          ],
        ),
      );
      if (ok != true || !mounted) return;
    }

    setState(() { _advancing = true; });
    try {
      final updated = await _service.advanceStage(_deal.id, status, tokenAmount: tokenAmount);
      if (!mounted) return;
      setState(() { _deal = updated; });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Deal: ${Deal.stageName(status)}.')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _advancing = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final deal = _deal;
    final nextStage = deal.nextForPartner;

    return Scaffold(
      appBar: BackAppBar(title: Text(deal.propertyTitle ?? 'Deal')),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.screenH),
        children: [
          Container(
            padding: const EdgeInsets.all(AppSpacing.lg),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppRadius.lg),
              boxShadow: AppColors.cardShadow,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  Formatters.price(deal.dealValue),
                  style: AppTextStyles.h1.copyWith(fontWeight: FontWeight.w700, color: AppColors.primaryDark),
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    _InfoChip(
                      label: 'Buyer channel partner',
                      value: deal.buyerAgent?.agentCode ?? '—',
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    _InfoChip(
                      label: 'Seller channel partner',
                      value: deal.sellerAgent?.agentCode ?? '—',
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  'Total commission ${Formatters.price(deal.totalCommission)} '
                  '(platform ${deal.platformPercent}% · you '
                  '${Formatters.price(deal.buyerCommission ?? deal.sellerCommission ?? 0)})',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Stage', style: AppTextStyles.h3),
                const SizedBox(height: AppSpacing.sm),
                for (final (i, stage) in Deal.stages.indexed) _stageRow(stage, reached: i <= _stageIndex, last: i == Deal.stages.length - 1),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          if (deal.statusReason != null) Text(deal.statusReason!, style: AppTextStyles.body),
          const SizedBox(height: AppSpacing.md),
          if (deal.status == 'CANCELLED')
            const Align(alignment: Alignment.centerLeft, child: StatusBadge(label: 'Cancelled', kind: BadgeKind.danger))
          else if (nextStage != null) ...[
            AppButton(
              label: 'Mark: ${Deal.stageName(nextStage)}',
              expand: true,
              loading: _advancing,
              onPressed: () => _advanceTo(nextStage),
            ),
            const SizedBox(height: AppSpacing.sm),
            TextButton(onPressed: _advancing ? null : () => _advanceTo('CANCELLED'), child: const Text('Cancel deal')),
          ],
        ],
      ),
    );
  }

  /// One step of the deal, joined to the next one by a line.
  Widget _stageRow(String stage, {required bool reached, required bool last}) => IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Column(
              children: [
                Icon(reached ? Icons.check_circle : Icons.radio_button_unchecked, color: reached ? AppColors.success : AppColors.border, size: 24),
                if (!last) Expanded(child: Container(width: 2, color: reached ? AppColors.success : AppColors.border)),
              ],
            ),
            const SizedBox(width: AppSpacing.s12),
            Padding(
              padding: EdgeInsets.only(top: 2, bottom: last ? 0 : AppSpacing.md),
              child: Text(Deal.stageName(stage), style: reached ? AppTextStyles.bodyBold : AppTextStyles.body.copyWith(color: AppColors.textMuted)),
            ),
          ],
        ),
      );
}

class _InfoChip extends StatelessWidget {
  const _InfoChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: AppSpacing.sm),
        decoration: BoxDecoration(
          color: AppColors.primaryLight,
          borderRadius: BorderRadius.circular(AppRadius.sm),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: Theme.of(context).textTheme.bodySmall),
            Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
          ],
        ),
      ),
    );
  }
}
