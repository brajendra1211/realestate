import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../network/api_client.dart';
import '../router/route_paths.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'app_button.dart';
import 'share_link_sheet.dart';

/// The coloured tag that answers "do I have to pay?" at a glance.
class PayStateTag extends StatelessWidget {
  const PayStateTag(this.state, {super.key});
  final String state;

  static (String, Color) of(String state) => switch (state) {
        'PAY' => ('Payment due', AppColors.error),
        'ACTIVE' => ('Plan active', AppColors.success),
        'FREE' => ('Nothing to pay', AppColors.primary),
        'WAIT' => ('Paid', AppColors.warning),
        _ => ('Ended', AppColors.textMuted),
      };

  @override
  Widget build(BuildContext context) {
    final (label, color) = of(state);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(AppRadius.pill)),
      child: Text(label, style: AppTextStyles.small.copyWith(color: color, fontWeight: FontWeight.w800)),
    );
  }
}

/// Goes up when a partner has paid for a plan, so screens still open underneath stop asking for the money.
final planChanged = ValueNotifier<int>(0);

/// "My plan and payments" for whoever is signed in (buyer, owner or channel partner), as worded by the server.
class MyPlanCards extends StatefulWidget {
  const MyPlanCards({super.key});

  @override
  State<MyPlanCards> createState() => _MyPlanCardsState();
}

class _MyPlanCardsState extends State<MyPlanCards> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  @override
  void initState() {
    super.initState();
    planChanged.addListener(_reload);
  }

  @override
  void dispose() {
    planChanged.removeListener(_reload);
    super.dispose();
  }

  Future<List<Map<String, dynamic>>> _load() async {
    final res = await ApiClient.instance.dio.get('/api/me/plan');
    return ((res.data as Map)['cards'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  void _reload() {
    if (mounted) setState(() { _future = _load(); });
  }

  Future<void> _open(Map<String, dynamic> action) async {
    switch (action['to']) {
      case 'agentPlan':
        await context.push(RoutePaths.agentSubscription);
      case 'myProperty':
        await context.push(RoutePaths.ownerStatus);
      case 'payments':
        await context.push(RoutePaths.buyerPayments);
      case 'search':
        context.go(RoutePaths.search);
        return;
      case 'link':
        await launchUrl(Uri.parse('${ApiClient.baseUrl}${action['path']}'), mode: LaunchMode.externalApplication);
    }
    _reload(); // a payment may have happened meanwhile
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        if (snap.hasError) {
          return TextButton(onPressed: _reload, child: const Text('Could not load your plan. Tap to try again.'));
        }
        final cards = snap.data;
        if (cards == null || cards.isEmpty) return const SizedBox.shrink();
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('My plan and payments', style: AppTextStyles.h3),
            const SizedBox(height: AppSpacing.sm),
            for (final c in cards) _card(c),
          ],
        );
      },
    );
  }

  Widget _card(Map<String, dynamic> c) {
    final state = c['state'] as String;
    final (_, color) = PayStateTag.of(state);
    final action = c['action'] == null ? null : Map<String, dynamic>.from(c['action'] as Map);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: AppSpacing.sm),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: state == 'PAY' ? Border.all(color: color, width: 1.5) : null,
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          PayStateTag(state),
          const SizedBox(height: AppSpacing.sm),
          Text('${c['title']}', style: AppTextStyles.bodyBold),
          for (final line in (c['lines'] as List))
            Padding(padding: const EdgeInsets.only(top: AppSpacing.xs), child: Text('$line', style: AppTextStyles.caption)),
          if (action != null) ...[
            const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: '${action['label']}',
              expand: true,
              variant: state == 'PAY' ? AppButtonVariant.primary : AppButtonVariant.secondary,
              onPressed: () => unawaited(_open(action)),
            ),
          ],
          // A payment anybody can make from a link: the owner or buyer can send it to someone else to pay.
          if (c['share'] != null) ...[
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Share payment link',
              icon: Icons.send_outlined,
              expand: true,
              variant: AppButtonVariant.secondary,
              onPressed: () {
                final share = Map<String, dynamic>.from(c['share'] as Map);
                unawaited(showShareLinkSheet(context, message: '${share['message']}', path: '${share['path']}'));
              },
            ),
          ],
        ],
      ),
    );
  }
}
