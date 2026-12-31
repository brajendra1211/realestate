import 'dart:async';

import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/widgets/with_amount_words.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/notifications/push_notifications.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/broadcast.dart';
import '../../../services/agent_broadcast_service.dart';
import '../../../services/agent_deals_service.dart';
import '../deals/agent_deal_detail_screen.dart';
import '../../../core/widgets/back_app_bar.dart';

/// Polls the chat thread every 4s while open — a lightweight REST-only
/// stand-in for the backend's Socket.io realtime chat, which isn't wired
/// into this app (see plan: a socket client is a stretch goal, not
/// required for the first pass).
class BroadcastDetailChatScreen extends StatefulWidget {
  const BroadcastDetailChatScreen({
    super.key,
    required this.broadcastId,
    required this.otherAgentId,
    required this.otherAgentLabel,
  });

  final String broadcastId;
  final String otherAgentId;
  final String otherAgentLabel;

  @override
  State<BroadcastDetailChatScreen> createState() => _BroadcastDetailChatScreenState();
}

class _BroadcastDetailChatScreenState extends State<BroadcastDetailChatScreen> {
  late final AgentBroadcastService _service;
  final _messageController = TextEditingController();
  List<AgentChatMessage> _messages = [];
  Timer? _pollTimer;
  bool _loading = true;
  String? _error;
  late final String _thread = '${widget.broadcastId}/${widget.otherAgentId}';
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _service = AgentBroadcastService(ApiClient.instance.dio);
    PushNotifications.openChat = _thread;
    _loadMessages();
    _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _loadMessages(silent: true));
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _messageController.dispose();
    if (PushNotifications.openChat == _thread) PushNotifications.openChat = null;
    super.dispose();
  }

  Future<void> _loadMessages({bool silent = false}) async {
    try {
      final messages = await _service.getChat(widget.broadcastId, widget.otherAgentId);
      if (!mounted) return;
      setState(() {
        _messages = messages;
        _loading = false;
        _error = null;
      });
    } catch (e) {
      // While it is open, a lost connection just waits for the next round.
      if (!silent && mounted) {
        setState(() {
          _loading = false;
          _error = e is ApiException ? errorMessageFor(e) : 'Could not load the chat.';
        });
      }
    }
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _startDeal() async {
    final dealValueController = TextEditingController();
    final propertyTitleController = TextEditingController();
    final result = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Start B2B deal'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: propertyTitleController,
              decoration: const InputDecoration(labelText: 'Property title (optional)'),
            ),
            const SizedBox(height: AppSpacing.sm),
            WithAmountWords(controller: dealValueController, child: TextField(
              controller: dealValueController,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Agreed deal value (INR)'),
            )),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Create deal'),
          ),
        ],
      ),
    );
    final dealValue = int.tryParse(dealValueController.text.trim());
    if (result != true || !mounted) return;
    if (dealValue == null || dealValue <= 0) return _say('Enter the deal value in rupees.');

    try {
      final deal = await AgentDealsService(ApiClient.instance.dio).createDeal(
        dealValue: dealValue,
        otherAgentId: widget.otherAgentId,
        broadcastId: widget.broadcastId,
        propertyTitle: propertyTitleController.text.trim().isEmpty
            ? null
            : propertyTitleController.text.trim(),
      );
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => AgentDealDetailScreen(dealId: deal.id, initial: deal),
        ),
      );
    } on ApiException catch (e) {
      if (mounted) _say(errorMessageFor(e));
    }
  }

  Future<void> _send() async {
    final text = _messageController.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() { _sending = true; });
    try {
      await _service.sendChatMessage(widget.broadcastId, widget.otherAgentId, text);
      _messageController.clear();
      await _loadMessages(silent: true);
    } on ApiException catch (e) {
      // The box keeps the typed text.
      if (mounted) _say(errorMessageFor(e));
    } finally {
      if (mounted) setState(() { _sending = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: Text('Chat · ${widget.otherAgentLabel}'),
        actions: [
          IconButton(
            icon: const Icon(Icons.handshake_outlined),
            tooltip: 'Start deal',
            onPressed: _error == null ? _startDeal : null,
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: _loading
                ? const BrandLoader()
                : _error != null
                ? ErrorView(message: _error!, onRetry: _loadMessages)
                : _messages.isEmpty
                ? const EmptyState(message: 'No messages yet. Say hello.', icon: Icons.forum_outlined)
                : ListView.builder(
                    // Starts at the newest message and stays there.
                    reverse: true,
                    padding: const EdgeInsets.all(AppSpacing.screenH),
                    itemCount: _messages.length,
                    itemBuilder: (context, index) {
                      final message = _messages[_messages.length - 1 - index];
                      final isMine = message.fromAgentId != widget.otherAgentId;
                      return Align(
                        alignment: isMine ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          constraints: BoxConstraints(
                            maxWidth: MediaQuery.sizeOf(context).width * 0.75,
                          ),
                          margin: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
                          padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                          decoration: BoxDecoration(
                            color: isMine ? AppColors.textPrimary : AppColors.surface,
                            border: isMine ? null : Border.all(color: AppColors.border),
                            borderRadius: BorderRadius.only(
                              topLeft: const Radius.circular(AppRadius.md),
                              topRight: const Radius.circular(AppRadius.md),
                              bottomLeft: Radius.circular(isMine ? AppRadius.md : 2),
                              bottomRight: Radius.circular(isMine ? 2 : AppRadius.md),
                            ),
                          ),
                          child: Text(
                            message.message,
                            style: TextStyle(
                              color: isMine ? AppColors.primaryLight : AppColors.textPrimary,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),
          SafeArea(
            child: Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _messageController,
                      maxLength: 2000,
                      buildCounter: (_, {required currentLength, required isFocused, maxLength}) => null,
                      decoration: const InputDecoration(
                        hintText: 'Message',
                        filled: true,
                        fillColor: AppColors.primaryLight,
                      ),
                      onSubmitted: (_) => _send(),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Material(
                    color: AppColors.primaryLight,
                    shape: const CircleBorder(),
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: _sending ? null : _send,
                      child: const Padding(
                        padding: EdgeInsets.all(AppSpacing.s12),
                        child: Icon(Icons.send_rounded, color: AppColors.primary, size: 20),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
