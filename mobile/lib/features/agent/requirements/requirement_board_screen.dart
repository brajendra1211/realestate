import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/info_card.dart';
import '../../../services/requirement_board_service.dart';
import '../../../core/widgets/app_card.dart';

/// Every open Buy requirement (from clients and from the company) in the partner's area.
/// "I can fulfil this" gives the partner the client's number and closes it for everyone else.
class RequirementBoardScreen extends StatefulWidget {
  const RequirementBoardScreen({super.key});

  @override
  State<RequirementBoardScreen> createState() => _RequirementBoardScreenState();
}

class _RequirementBoardScreenState extends State<RequirementBoardScreen> {
  late final RequirementBoardService _service = RequirementBoardService(ApiClient.instance.dio);
  late var _future = _service.board();
  String? _busyId;

  void _reload() => setState(() { _future = _service.board(); });

  Future<void> _fulfil(BoardItem item) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Fulfil this requirement?'),
        content: const Text('You will get the client\'s name and phone number, and this requirement closes for every other partner. Please call the client and help them.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Yes, I can fulfil')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() { _busyId = item.id; });
    try {
      final r = await _service.fulfil(item.id);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Client details'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(r.clientName, style: AppTextStyles.bodyBold),
              const SizedBox(height: AppSpacing.xs),
              Text(r.clientPhone ?? 'No number on file. Please contact the company.'),
            ],
          ),
          actions: [
            if (r.clientPhone != null)
              TextButton(onPressed: () => launchUrl(Uri.parse('tel:${r.clientPhone}')), child: const Text('Call now')),
            TextButton(onPressed: () => Navigator.pop(c), child: const Text('Done')),
          ],
        ),
      );
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) {
        setState(() { _busyId = null; });
        _reload();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const BackAppBar(title: Text('Requirement board')),
      body: RefreshIndicator(
        onRefresh: () async => _reload(),
        child: FutureBuilder(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const BrandLoader();
            if (snap.hasError) return ErrorView(message: snap.error is ApiException ? errorMessageFor(snap.error as ApiException) : "Could not load. Try again.", onRetry: _reload);
            final items = snap.data!.open;
            final taken = snap.data!.taken;
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                Text('Buy requirements from clients and the company in your area. If you have the property, tap "I can fulfil this".', style: Theme.of(context).textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.sm),
                OutlinedButton.icon(
                  onPressed: () => context.push(RoutePaths.agentBroadcast),
                  icon: const Icon(Icons.campaign_outlined),
                  label: const Text('Requirements from other partners (chat)'),
                ),
                const SizedBox(height: AppSpacing.md),
                if (items.isEmpty)
                  const EmptyState(message: 'No open requirements in your area right now.', icon: Icons.receipt_long_outlined)
                else
                  for (final i in items) _card(i),
                if (taken.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.md),
                  Text('Clients you took', style: AppTextStyles.h2),
                  const SizedBox(height: AppSpacing.sm),
                  for (final t in taken)
                    InfoCard(
                      icon: Icons.person_outline,
                      title: t.name,
                      facts: [(Icons.receipt_long_outlined, t.about), (Icons.call_outlined, t.phone ?? 'No number on file. Please contact the company.')],
                      actions: [if (t.phone != null) AppButton(label: 'Call', icon: Icons.call_outlined, onPressed: () => launchUrl(Uri.parse('tel:${t.phone}')))],
                    ),
                ],
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _card(BoardItem i) {
    final where = [i.society, i.locality, i.city].where((e) => e.isNotEmpty).join(', ');
    final what = [
      if (i.propertyType != null) i.propertyType!.replaceAll('_', ' '),
      if (i.bhk != null) '${i.bhk} BHK',
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: AppCard(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(what.isEmpty ? 'Buy requirement' : what, style: AppTextStyles.bodyBold)),
                if (i.byCompany) const _Tag('Company', AppColors.primary),
                if (i.highPriority) const Padding(padding: EdgeInsets.only(left: 6), child: _Tag('High value', AppColors.warning)),
              ],
            ),
            const SizedBox(height: 2),
            Text(where.isEmpty ? 'Location not given' : where, style: Theme.of(context).textTheme.bodyMedium),
            if (i.distanceKm != null) Text('${i.distanceKm!.toStringAsFixed(1)} km away', style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: AppSpacing.sm),
            for (final r in i.rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 2),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(width: 104, child: Text(r.$1, style: Theme.of(context).textTheme.bodySmall)),
                    Expanded(child: Text(r.$2, style: const TextStyle(fontWeight: FontWeight.w600))),
                  ],
                ),
              ),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'I can fulfil this', expand: true, loading: _busyId == i.id, onPressed: _busyId == null ? () => _fulfil(i) : null),
          ],
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.label, this.color);
  final String label;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
        child: Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w700)),
      );
}
