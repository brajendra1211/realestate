import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/endpoints.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';

typedef PartnerChangeRow = ({String summary, String reason, DateTime at});

Future<List<PartnerChangeRow>> fetchPartnerChanges() async {
  final res = await ApiClient.instance.dio.get(Endpoints.agentPartnerChanges);
  return [
    for (final c in (res.data['changes'] as List<dynamic>? ?? []))
      (
        summary: [
          if (c['customerName'] case final String name when name.isNotEmpty) name,
          if (c['summary'] case final String s when s.trim().isNotEmpty) s else c['kind'] == 'OWNER' ? 'Owner request' : 'Buyer request',
        ].join(' · '),
        reason: c['reason'] as String? ?? '',
        at: DateTime.tryParse(c['createdAt'] as String? ?? '')?.toLocal() ?? DateTime.now(),
      ),
  ];
}

String _ago(DateTime at) {
  final d = DateTime.now().difference(at);
  if (d.inMinutes < 1) return 'just now';
  if (d.inHours < 1) return '${d.inMinutes} min ago';
  if (d.inDays < 1) return '${d.inHours} h ago';
  return '${d.inDays} d ago';
}

/// "Customer changed partner": requests a customer took away from this partner, with the reason they gave.
class PartnerChangesCard extends StatefulWidget {
  const PartnerChangesCard({super.key, this.load = fetchPartnerChanges});

  final Future<List<PartnerChangeRow>> Function() load;

  @override
  State<PartnerChangesCard> createState() => _PartnerChangesCardState();
}

class _PartnerChangesCardState extends State<PartnerChangesCard> {
  late final Future<List<PartnerChangeRow>> _rows = widget.load();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<PartnerChangeRow>>(
      future: _rows,
      builder: (context, snap) {
        final rows = snap.data ?? const <PartnerChangeRow>[];
        if (rows.isEmpty) return const SizedBox.shrink();
        return Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: AppSpacing.md),
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            color: AppColors.warning.withValues(alpha: 0.10),
            borderRadius: BorderRadius.circular(AppRadius.lg),
            border: Border.all(color: AppColors.warning.withValues(alpha: 0.5)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.warning_amber_outlined, color: AppColors.warning, size: 20),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(child: Text('Customer changed partner', style: AppTextStyles.bodyBold)),
                ],
              ),
              const SizedBox(height: AppSpacing.xs),
              Text('They are not your customers any more. Answer calls quickly and visit on time to keep them.', style: AppTextStyles.caption),
              for (final r in rows.take(5)) ...[
                const SizedBox(height: AppSpacing.s12),
                Text(r.summary, style: AppTextStyles.bodyBold),
                Text('Reason: ${r.reason}', style: AppTextStyles.caption.copyWith(color: AppColors.error)),
                Text(_ago(r.at), style: AppTextStyles.small),
              ],
            ],
          ),
        );
      },
    );
  }
}
