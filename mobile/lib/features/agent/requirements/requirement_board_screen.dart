import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../services/requirement_board_service.dart';
import 'client_need_card.dart';

/// Every open Buy requirement (from clients and from the company) in the partner's area.
/// "Take this client" gives the partner the client's number and closes it for everyone else.
class RequirementBoardScreen extends StatefulWidget {
  const RequirementBoardScreen({super.key});

  @override
  State<RequirementBoardScreen> createState() => _RequirementBoardScreenState();
}

class _RequirementBoardScreenState extends State<RequirementBoardScreen> {
  late final RequirementBoardService _service = RequirementBoardService(ApiClient.instance.dio);
  late var _future = _service.board();
  String? _busyId;
  bool _showTaken = false;

  void _reload() => setState(() { _future = _service.board(); });

  Future<void> _fulfil(BoardItem item) async {
    setState(() { _busyId = item.id; });
    try {
      await _service.fulfil(item.id);
      _showTaken = true; // the number is there
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('The client is yours. Please call now.')));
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
                Text('Clients who want to buy, in your city or within 25 km. The first partner to take a client gets the name and number.', style: AppTextStyles.body),
                const SizedBox(height: AppSpacing.sm),
                Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.sm,
                  children: [
                    AppChip(label: 'New (${items.length})', selected: !_showTaken, onTap: () => setState(() { _showTaken = false; })),
                    AppChip(label: 'Taken by you (${taken.length})', selected: _showTaken, onTap: () => setState(() { _showTaken = true; })),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                if (_showTaken && taken.isEmpty)
                  const EmptyState(message: 'You have not taken a client yet.', icon: Icons.receipt_long_outlined)
                else if (_showTaken)
                  for (final t in taken) ClientNeedCard(need: t.need, atLabel: 'Taken', taken: true, clientName: t.name, clientPhone: t.phone)
                else if (items.isEmpty)
                  const EmptyState(message: 'No open requirements in your area right now.', icon: Icons.receipt_long_outlined)
                else
                  for (final i in items)
                    ClientNeedCard(need: i.need, badge: i.highPriority ? 'High value client' : null, busy: _busyId == i.id, onTake: _busyId == null ? () => _fulfil(i) : null),
                const SizedBox(height: AppSpacing.sm),
                OutlinedButton.icon(
                  onPressed: () => context.push(RoutePaths.agentTasks),
                  icon: const Icon(Icons.flag_outlined),
                  label: const Text('Clients who want a home on rent'),
                ),
                const SizedBox(height: AppSpacing.sm),
                OutlinedButton.icon(
                  onPressed: () => context.push(RoutePaths.agentBroadcast),
                  icon: const Icon(Icons.campaign_outlined),
                  label: const Text('Requirements from other partners (chat)'),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
