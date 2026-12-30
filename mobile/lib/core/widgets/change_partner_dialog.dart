import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Why a customer wants another partner (same codes as the server's PARTNER_CHANGE_REASONS).
const kPartnerChangeReasons = <(String, String)>[
  ('NOT_PICKING_CALLS', 'Partner is not picking up my calls'),
  ('NOT_COMING', 'Partner did not come to visit'),
  ('TOO_LATE', 'Partner is taking too long'),
  ('BAD_BEHAVIOUR', "Partner's behaviour was not good"),
  ('EXTRA_MONEY', 'Partner asked for extra money'),
  ('NOT_INTERESTED', 'Partner is not interested in my request'),
  ('OTHER', 'Other reason'),
];

/// The ones offered to a buyer who changes the partner of every property (same as the server's BUYER_CHANGE_REASONS).
const kBuyerChangeReasons = {'NOT_PICKING_CALLS', 'NOT_COMING', 'BAD_BEHAVIOUR', 'OTHER'};

/// "Do you want another partner?" with the reasons to pick from ([only] these codes, or all). Returns the chosen reason
/// code, or null if the customer cancels. The partner is told the reason.
Future<String?> askChangePartnerReason(BuildContext context, {Set<String>? only}) {
  String? reason;
  return showDialog<String>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setDialog) => AlertDialog(
        title: const Text('Change partner?'),
        content: SizedBox(
          width: double.maxFinite,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Do you want another partner? Tell us why. Your current partner will be told the reason.', style: AppTextStyles.caption),
                const SizedBox(height: 8),
                RadioGroup<String>(
                  groupValue: reason,
                  onChanged: (v) => setDialog(() => reason = v),
                  child: Column(
                    children: [
                      for (final r in kPartnerChangeReasons.where((r) => only?.contains(r.$1) ?? true))
                        RadioListTile<String>(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          value: r.$1,
                          title: Text(r.$2, style: AppTextStyles.body),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.primary),
            onPressed: reason == null ? null : () => Navigator.of(ctx).pop(reason),
            child: const Text('Change partner'),
          ),
        ],
      ),
    ),
  );
}
