import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../services/requirement_board_service.dart';
import '../../../core/widgets/app_card.dart';

/// The customer's own Buy and Rent requirements and whether a partner has taken them up.
class MyRequirementsScreen extends StatefulWidget {
  const MyRequirementsScreen({super.key});

  @override
  State<MyRequirementsScreen> createState() => _MyRequirementsScreenState();
}

class _MyRequirementsScreenState extends State<MyRequirementsScreen> {
  late final RequirementBoardService _service = RequirementBoardService(ApiClient.instance.dio);
  late Future<List<Map<String, dynamic>>> _future = _service.mine();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const BackAppBar(title: Text('My requirements')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) return const BrandLoader();
          if (snap.hasError) return ErrorView(message: snap.error is ApiException ? errorMessageFor(snap.error as ApiException) : "Could not load. Try again.", onRetry: () => setState(() { _future = _service.mine(); }));
          final items = snap.data ?? [];
          if (items.isEmpty) return const EmptyState(message: 'You have not posted a requirement yet.', icon: Icons.receipt_long_outlined);
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              for (final r in items)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.md),
                  child: AppCard(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text([r['purpose'] == 'RENT' ? 'On rent' : 'To buy', r['propertyType'] ?? 'Any type', r['locality'], r['city']].where((e) => e != null && '$e'.isNotEmpty).join(' · ').replaceAll('_', ' '), style: AppTextStyles.bodyBold),
                        if ((r['budget'] as String?)?.isNotEmpty ?? false) Text('Budget ${r['budget']}', style: Theme.of(context).textTheme.bodyMedium),
                        const SizedBox(height: AppSpacing.sm),
                        if (r['fulfilled'] == true) ...[
                          const Row(children: [Icon(Icons.check_circle, color: AppColors.success, size: 18), SizedBox(width: 6), Text('Fulfilled', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.success))]),
                          if (r['partnerName'] != null) Text('Partner: ${r['partnerName']}${r['partnerPhone'] != null ? ' · ${r['partnerPhone']}' : ''}'),
                          if (r['partnerPhone'] != null)
                            TextButton(onPressed: () => launchUrl(Uri.parse('tel:${r['partnerPhone']}')), child: const Text('Call partner')),
                        ] else
                          Text(r['purpose'] == 'RENT' ? 'Waiting for a partner to accept.' : 'Waiting. Our team will contact you within 24 to 48 hours.', style: const TextStyle(fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
