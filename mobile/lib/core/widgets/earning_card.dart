import 'package:flutter/material.dart';

import '../../models/agent_payment_history.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import '../utils/formatters.dart';
import 'info_card.dart';
import 'property_code.dart';

/// One credit in the partner's wallet: what for, how much, who paid and for which property.
class EarningCard extends StatelessWidget {
  const EarningCard(this.entry, {super.key});

  final CommissionEntry entry;

  @override
  Widget build(BuildContext context) => InfoCard(
        icon: Icons.currency_rupee,
        color: AppColors.successDark,
        title: CommissionEntry.titleOf(entry.type),
        trailing: Text('+${Formatters.price(entry.amount)}', style: AppTextStyles.h3.copyWith(color: AppColors.successDark)),
        facts: [
          (Icons.person_outline, entry.payer == null ? null : 'From: ${entry.payer}'),
          (Icons.home_work_outlined, entry.property),
          (null, entry.note),
          (Icons.event_outlined, Formatters.date(entry.createdAt)),
        ],
        body: entry.propertyCode == null ? null : PropertyCode(entry.propertyCode!),
      );
}
