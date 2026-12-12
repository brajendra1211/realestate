import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../services/daily_task_service.dart';

/// Rent customers sent to this partner. No buzzer: an ordinary alert, then the details wait here.
/// The first to accept gets the customer's number.
class DailyTaskScreen extends StatefulWidget {
  const DailyTaskScreen({super.key});

  @override
  State<DailyTaskScreen> createState() => _DailyTaskScreenState();
}

class _DailyTaskScreenState extends State<DailyTaskScreen> {
  late final DailyTaskService _service = DailyTaskService(ApiClient.instance.dio);
  late Future<List<DailyTask>> _future = _service.items();
  String? _busyId;

  void _reload() => setState(() { _future = _service.items(); });

  Future<void> _accept(DailyTask task) async {
    setState(() { _busyId = task.id; });
    try {
      await _service.accept(task.id);
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.code.contains(' ') ? e.code : errorMessageFor(e))));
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
      appBar: const BackAppBar(title: Text('Daily Task')),
      body: RefreshIndicator(
        onRefresh: () async => _reload(),
        child: FutureBuilder<List<DailyTask>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
            if (snap.hasError) return ErrorView(message: snap.error is ApiException ? errorMessageFor(snap.error as ApiException) : "Could not load. Try again.", onRetry: _reload);
            final items = snap.data ?? [];
            final fresh = items.where((t) => !t.accepted).toList();
            final mine = items.where((t) => t.accepted).toList();
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                if (items.isEmpty) const EmptyState(message: 'No task right now. New rent customers in your area show up here.', icon: Icons.event_available_outlined),
                if (fresh.isNotEmpty) ...[
                  Text('New tasks (${fresh.length})', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  for (final t in fresh) _card(t),
                ],
                if (mine.isNotEmpty) ...[
                  Text('Accepted by you', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  for (final t in mine) _card(t),
                ],
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _card(DailyTask t) {
    return Card(
      margin: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${t.propertyType?.replaceAll('_', ' ') ?? 'Any property'} on rent', style: AppTextStyles.bodyBold),
            const SizedBox(height: 2),
            Text(t.where, style: Theme.of(context).textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.sm),
            for (final r in t.rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 2),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(width: 120, child: Text(r.$1, style: Theme.of(context).textTheme.bodySmall)),
                    Expanded(child: Text(r.$2, style: const TextStyle(fontWeight: FontWeight.w600))),
                  ],
                ),
              ),
            const SizedBox(height: AppSpacing.md),
            if (t.accepted) ...[
              Text([t.clientName, t.clientPhone].whereType<String>().join(' · '), style: AppTextStyles.body.copyWith(color: AppColors.primary, fontWeight: FontWeight.w700)),
              if (t.clientPhone != null) ...[
                const SizedBox(height: AppSpacing.sm),
                AppButton(label: 'Call customer', icon: Icons.call_outlined, expand: true, onPressed: () => launchUrl(Uri(scheme: 'tel', path: t.clientPhone))),
              ],
            ] else
              AppButton(label: 'Accept task', expand: true, loading: _busyId == t.id, onPressed: _busyId == null ? () => _accept(t) : null),
          ],
        ),
      ),
    );
  }
}
