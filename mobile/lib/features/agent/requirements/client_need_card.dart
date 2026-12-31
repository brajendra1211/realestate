import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/call_whatsapp_row.dart';
import '../../../core/widgets/detail_rows.dart';
import '../../../core/widgets/info_card.dart';
import '../../../models/client_need.dart';

/// One client on a partner's list: what, where and every answer; then "Take this client", or the client's number.
class ClientNeedCard extends StatelessWidget {
  const ClientNeedCard({super.key, required this.need, this.atLabel = 'Posted', this.badge, this.taken = false, this.clientName, this.clientPhone, this.busy = false, this.onTake});

  final ClientNeed need;
  final String atLabel;
  final String? badge;
  final bool taken;
  final String? clientName;
  final String? clientPhone;
  final bool busy;
  final VoidCallback? onTake;

  @override
  Widget build(BuildContext context) {
    final km = need.distanceKm;
    return InfoCard(
      icon: Icons.person_search_outlined,
      title: need.title,
      facts: [
        (Icons.location_on_outlined, [need.where.isEmpty ? 'Location not given' : need.where, if (km != null) '${km.toStringAsFixed(1)} km away'].join(' · ')),
        (Icons.event_outlined, need.at == null ? null : '$atLabel ${Formatters.dateTime(need.at!)}'),
      ],
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (badge != null)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Text(badge!, style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w700)),
            ),
          DetailRows(need.rows),
          const SizedBox(height: AppSpacing.sm),
          if (taken) ...[
            Text(clientName ?? 'Client', style: AppTextStyles.h3),
            Text(clientPhone ?? 'No number on file. Please contact the company.', style: AppTextStyles.body),
            if (clientPhone != null) ...[
              const SizedBox(height: AppSpacing.sm),
              CallWhatsAppRow(
                phone: clientPhone!,
                text: 'Hello ${clientName ?? ''}, I am your Pronesto channel partner. You are looking for: ${need.title}, ${need.where}. When can we talk?',
              ),
            ],
          ] else ...[
            Text('Take the client to get the name and number.', style: AppTextStyles.caption),
            const SizedBox(height: AppSpacing.sm),
            AppButton(label: 'Take this client', expand: true, loading: busy, onPressed: onTake),
          ],
        ],
      ),
    );
  }
}
