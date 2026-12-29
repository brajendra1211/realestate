import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/enum_labels.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_avatar.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/leaderboard_entry.dart';
import '../../../services/leaderboard_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';

class LeaderboardScreen extends StatefulWidget {
  const LeaderboardScreen({super.key});

  @override
  State<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

class _LeaderboardScreenState extends State<LeaderboardScreen> {
  late final LeaderboardService _service;
  late Future<LeaderboardData> _future;

  @override
  void initState() {
    super.initState();
    _service = LeaderboardService(ApiClient.instance.dio);
    _future = _service.getLeaderboard();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Partner ranking')),
      body: FutureBuilder<LeaderboardData>(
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
              onRetry: () => setState(() {
                _future = _service.getLeaderboard();
              }),
            );
          }

          final data = snapshot.data!;
          if (data.agentsOfWeek.isEmpty &&
              data.ticker.isEmpty &&
              data.areaDominance.isEmpty) {
            return const EmptyState(
              message: 'No partner has earned a place yet this week. Deals, quick answers and good ratings count.',
              icon: Icons.leaderboard_outlined,
            );
          }

          final top = data.agentsOfWeek;
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.screenH),
            children: [
              if (top.isNotEmpty) ...[
                NightPanel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Channel Partners of the week', style: AppTextStyles.h2.copyWith(color: AppColors.onNight)),
                      const SizedBox(height: AppSpacing.lg),
                      _Podium(top.take(3).toList()),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.s12),
                for (final (i, a) in top.indexed.skip(3))
                  _line(Text('${i + 1}', style: AppTextStyles.h3), a.agentName, '${EnumLabels.badge(a.badge)}${a.city != null ? ' · ${a.city}' : ''}', a.agentCode),
                const SizedBox(height: AppSpacing.s12),
              ],
              if (data.areaDominance.isNotEmpty) ...[
                Text('Area leaders', style: AppTextStyles.h2),
                const SizedBox(height: AppSpacing.sm),
                for (final area in data.areaDominance)
                  _line(
                    const Icon(Icons.flag_rounded, color: AppColors.primary),
                    area.agentName,
                    'King of ${area.area}',
                    area.listingCount == 1 ? '1 listing' : '${area.listingCount} listings',
                  ),
                const SizedBox(height: AppSpacing.s12),
              ],
              if (data.ticker.isNotEmpty) ...[
                Text("Today's activity", style: AppTextStyles.h2),
                const SizedBox(height: AppSpacing.sm),
                AppCard(
                  child: Column(
                    children: [
                      for (final t in data.ticker)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Row(
                            children: [
                              const Icon(Icons.bolt_rounded, color: AppColors.primary, size: 20),
                              const SizedBox(width: AppSpacing.s12),
                              Expanded(child: Text('${t.agentCode} ${t.label}', style: AppTextStyles.body.copyWith(color: AppColors.textPrimary))),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _line(Widget lead, String title, String note, String end) => Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: AppCard(
          child: Row(
            children: [
              SizedBox(width: 32, child: Center(child: lead)),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [Text(title, style: AppTextStyles.bodyBold), Text(note, style: AppTextStyles.caption)],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Text(end, style: AppTextStyles.small),
            ],
          ),
        ),
      );
}

/// The first three on steps that rise into place: second, first, third.
class _Podium extends StatelessWidget {
  const _Podium(this.top);

  final List<AgentOfWeekCard> top;

  @override
  Widget build(BuildContext context) {
    final order = [if (top.length > 1) 1, 0, if (top.length > 2) 2];
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: MediaQuery.disableAnimationsOf(context) ? 1 : 0, end: 1),
      duration: const Duration(milliseconds: 900),
      curve: Curves.easeOutCubic,
      builder: (context, t, _) => Row(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [for (final i in order) Flexible(child: SizedBox(width: 130, child: _step(i, t)))],
      ),
    );
  }

  Widget _step(int i, double t) {
    final a = top[i];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Column(
        children: [
          AppAvatar(name: a.agentName, size: i == 0 ? 64 : 50),
          const SizedBox(height: AppSpacing.sm),
          Text(
            a.agentName,
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.caption.copyWith(color: AppColors.onNight, fontWeight: FontWeight.w700),
          ),
          Text(
            EnumLabels.badge(a.badge),
            textAlign: TextAlign.center,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.small.copyWith(color: AppColors.onNightMuted),
          ),
          const SizedBox(height: AppSpacing.sm),
          Container(
            height: 16 + const [84.0, 58.0, 40.0][i] * t,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              gradient: i == 0 ? AppColors.gradientPrimary : null,
              color: i == 0 ? null : AppColors.nightRaised,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(AppRadius.sm)),
            ),
            child: FittedBox(child: Text('${i + 1}', style: AppTextStyles.h1.copyWith(color: AppColors.onNight))),
          ),
        ],
      ),
    );
  }
}
