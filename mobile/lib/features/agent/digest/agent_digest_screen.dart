import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/agent_digest.dart';
import '../../../services/agent_digest_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/theme/app_text_styles.dart';

class AgentDigestScreen extends StatefulWidget {
  const AgentDigestScreen({super.key});

  @override
  State<AgentDigestScreen> createState() => _AgentDigestScreenState();
}

class _AgentDigestScreenState extends State<AgentDigestScreen> {
  late final AgentDigestService _service;
  late Future<AgentDigest> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentDigestService(ApiClient.instance.dio);
    _future = _service.getDigest();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text("Today's Digest")),
      body: FutureBuilder<AgentDigest>(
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
              onRetry: () => setState(() { _future = _service.getDigest(); }),
            );
          }
          final digest = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              NightPanel(
                child: Column(
                  children: [
                    Text(
                      'New listings in last 24h',
                      style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      '${digest.totalCount}',
                      style: AppTextStyles.display.copyWith(fontWeight: FontWeight.w700, color: AppColors.onNight),
                    ),
                    Text(
                      'within 10km of your shop',
                      style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              if (digest.groups.isEmpty)
                const EmptyState(
                  message: 'No new listings nearby in the last 24 hours.',
                  icon: Icons.summarize_outlined,
                )
              else
                ...digest.groups.map((g) => InfoCard(
                        icon: Icons.location_city,
                        title: g.locality,
                        trailing: Text('${g.count}', style: AppTextStyles.h2.copyWith(color: AppColors.primaryDark)),
                        facts: [(null, g.bedrooms != null ? '${g.bedrooms}BHK' : 'Mixed configs')],
                      )),
            ],
          );
        },
      ),
    );
  }
}
