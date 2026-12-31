import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/broadcast.dart';
import '../../../services/agent_broadcast_service.dart';
import 'broadcast_create_screen.dart';
import 'broadcast_detail_chat_screen.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';

class AgentBroadcastListScreen extends StatefulWidget {
  const AgentBroadcastListScreen({super.key, this.nearby = false});

  /// Opens on the requirements of other partners (a tap on their notification).
  final bool nearby;

  @override
  State<AgentBroadcastListScreen> createState() => _AgentBroadcastListScreenState();
}

class _AgentBroadcastListScreenState extends State<AgentBroadcastListScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  late final AgentBroadcastService _service;
  late Future<List<Broadcast>> _ownFuture;
  late Future<List<Broadcast>> _nearbyFuture;
  String? _answering;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this, initialIndex: widget.nearby ? 1 : 0);
    _service = AgentBroadcastService(ApiClient.instance.dio);
    _ownFuture = _service.getOwn();
    _nearbyFuture = _service.getNearby();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _reloadOwn() => setState(() { _ownFuture = _service.getOwn(); });
  void _reloadNearby() => setState(() { _nearbyFuture = _service.getNearby(); });

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _openChat(Broadcast b, String agentId, String? label) => Navigator.of(context).push<void>(
        MaterialPageRoute(builder: (_) => BroadcastDetailChatScreen(broadcastId: b.id, otherAgentId: agentId, otherAgentLabel: label ?? 'Partner')),
      );

  /// Answers the requirement and opens the chat with the partner who posted it.
  Future<void> _respond(Broadcast b) async {
    if (_answering != null) return;
    setState(() { _answering = b.id; });
    try {
      if (!b.responded) await _service.respond(b.id);
      if (!mounted) return;
      await _openChat(b, b.agentId, b.agentCode);
    } on ApiException catch (e) {
      if (mounted) _say(errorMessageFor(e));
    } finally {
      if (mounted) {
        setState(() { _answering = null; });
        _reloadNearby();
      }
    }
  }

  Future<void> _close(Broadcast b) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Close this requirement?'),
        content: const Text('Other partners will no longer see it. Your open chats stay.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep it')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Close it')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await _service.close(b.id);
    } on ApiException catch (e) {
      if (mounted) _say(errorMessageFor(e));
    }
    if (mounted) _reloadOwn();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: const Text('B2B Broadcasts'),
        bottom: TabBar(
          controller: _tabController,
          tabs: const [Tab(text: 'My requirements'), Tab(text: 'From partners')],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.primary,
        foregroundColor: AppColors.textOnPrimary,
        onPressed: () async {
          final created = await Navigator.of(context).push<bool>(
            MaterialPageRoute(builder: (_) => const BroadcastCreateScreen()),
          );
          if (created == true && mounted) {
            _tabController.animateTo(0);
            _reloadOwn();
            _say('Sent. Partners in that area are being told.');
          }
        },
        icon: const Icon(Icons.campaign_outlined),
        label: const Text('Post requirement'),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          RefreshIndicator(onRefresh: () async => _reloadOwn(), child: _buildOwnTab()),
          RefreshIndicator(onRefresh: () async => _reloadNearby(), child: _buildNearbyTab()),
        ],
      ),
    );
  }

  Widget _buildOwnTab() {
    return FutureBuilder<List<Broadcast>>(
      future: _ownFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const BrandLoader();
        }
        if (snapshot.hasError) {
          final message = snapshot.error is ApiException
              ? errorMessageFor(snapshot.error as ApiException)
              : 'Something went wrong.';
          return ErrorView(message: message, onRetry: () => setState(() { _ownFuture = _service.getOwn(); }));
        }
        final broadcasts = snapshot.data ?? [];
        if (broadcasts.isEmpty) {
          return const EmptyState(
            message: 'You haven\'t posted any B2B requirements yet.',
            icon: Icons.campaign_outlined,
          );
        }
        return ListView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          // Room at the end, so the button never covers the last card.
          padding: const EdgeInsets.fromLTRB(AppSpacing.screenH, AppSpacing.screenH, AppSpacing.screenH, 96),
          itemCount: broadcasts.length,
          itemBuilder: (context, index) {
            final b = broadcasts[index];
            return InfoCard(
              icon: Icons.campaign_outlined,
              title: b.title,
              trailing: b.status == 'OPEN'
                  ? IconButton(
                      icon: const Icon(Icons.close),
                      tooltip: 'Close',
                      onPressed: () => _close(b),
                    )
                  : const StatusBadge(label: 'Closed', kind: BadgeKind.neutral),
              facts: [
                (Icons.payments_outlined, '${Formatters.price(b.budgetMin)} - ${Formatters.price(b.budgetMax)}'),
                (Icons.location_on_outlined, [b.society, 'Radius: ${Broadcast.radiusLabel(b.radiusKm)}'].nonNulls.join(' · ')),
                (Icons.forum_outlined, b.responses.isEmpty ? 'No answers yet' : b.responses.length == 1 ? '1 answer' : '${b.responses.length} answers'),
                (Icons.info_outline, b.status == 'OPEN' ? 'Partners in this area can see it and reply.' : 'You closed it, so other partners no longer see it.'),
              ],
              actions: [if (b.responses.isNotEmpty) AppButton(label: 'Open chat', onPressed: () => _pickResponderAndChat(b))],
            );
          },
        );
      },
    );
  }

  Future<void> _pickResponderAndChat(Broadcast b) async {
    final responder = b.responses.length == 1 ? b.responses.single : await showDialog<BroadcastResponse>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Chat with'),
        children: b.responses
            .map((r) => SimpleDialogOption(
                  onPressed: () => Navigator.of(context).pop(r),
                  child: Text([r.agentName, r.agentCode].nonNulls.join(' · ')),
                ))
            .toList(),
      ),
    );
    if (responder == null || !mounted) return;
    await _openChat(b, responder.agentId, responder.agentCode);
    if (mounted) _reloadOwn();
  }

  Widget _buildNearbyTab() {
    return FutureBuilder<List<Broadcast>>(
      future: _nearbyFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const BrandLoader();
        }
        if (snapshot.hasError) {
          final message = snapshot.error is ApiException ? errorMessageFor(snapshot.error as ApiException) : 'Something went wrong.';
          return ErrorView(
              message: message, onRetry: () => setState(() { _nearbyFuture = _service.getNearby(); }));
        }
        final broadcasts = snapshot.data ?? [];
        if (broadcasts.isEmpty) {
          return const EmptyState(
            message: 'No requirements from other partners near you right now.',
            icon: Icons.campaign_outlined,
          );
        }
        return ListView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          // Room at the end, so the button never covers the last card.
          padding: const EdgeInsets.fromLTRB(AppSpacing.screenH, AppSpacing.screenH, AppSpacing.screenH, 96),
          itemCount: broadcasts.length,
          itemBuilder: (context, index) {
            final b = broadcasts[index];
            return InfoCard(
              icon: Icons.campaign_outlined,
              title: b.title,
              facts: [
                (Icons.badge_outlined, b.agentCode),
                (Icons.payments_outlined, '${Formatters.price(b.budgetMin)} - ${Formatters.price(b.budgetMax)}'),
                (Icons.location_on_outlined, [b.society, if (b.distanceKm != null) '${b.distanceKm!.toStringAsFixed(1)} km away'].nonNulls.join(' · ')),
                (Icons.info_outline, b.status == 'OPEN' ? null : 'The partner has closed it. Your chat stays open.'),
              ],
              actions: [AppButton(label: b.responded ? 'Open chat' : b.reply, loading: _answering == b.id, onPressed: () => _respond(b))],
            );
          },
        );
      },
    );
  }
}
