import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../services/daily_task_service.dart';
import '../requirements/client_need_card.dart';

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
            if (snap.connectionState != ConnectionState.done) return const BrandLoader();
            if (snap.hasError) return ErrorView(message: snap.error is ApiException ? errorMessageFor(snap.error as ApiException) : "Could not load. Try again.", onRetry: _reload);
            final items = snap.data ?? [];
            final fresh = items.where((t) => !t.accepted).toList();
            final mine = items.where((t) => t.accepted).toList();
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                if (items.isEmpty) const EmptyState(message: 'No client right now. New rent customers in your area show up here.', icon: Icons.event_available_outlined),
                if (fresh.isNotEmpty) ...[
                  Text('New clients (${fresh.length})', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: AppSpacing.sm),
                  for (final t in fresh) _card(t),
                ],
                if (mine.isNotEmpty) ...[
                  Text('Clients you took (${mine.length})', style: Theme.of(context).textTheme.titleMedium),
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

  Widget _card(DailyTask t) => ClientNeedCard(
        need: t.need,
        taken: t.accepted,
        clientName: t.clientName,
        clientPhone: t.clientPhone,
        busy: _busyId == t.id,
        onTake: _busyId == null ? () => _accept(t) : null,
      );
}
