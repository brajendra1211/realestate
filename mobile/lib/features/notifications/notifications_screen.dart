import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/notifications/notification_bell.dart';
import '../../core/notifications/push_notifications.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/utils/error_messages.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/widgets/brand_logo.dart';
import '../../core/widgets/empty_state.dart';
import '../../core/widgets/error_view.dart';
import '../../providers/agent_auth_provider.dart';

/// The screen a saved notification is about, or null when there is none.
String? notificationLocation(Map<String, dynamic> data, {required bool partner}) {
  final type = data['type'];
  if (!partner) return type == 'listing-request' ? RoutePaths.ownerStatus : null;
  return switch (type) {
    'task' || 'requirement' || 'broadcast' || 'broadcast-chat' || 'deal' => incomingRingLocation(data.map((k, v) => MapEntry(k, '$v'))),
    'listing-request' || 'owner-assigned' => RoutePaths.agentOwnerRequests,
    'buyer-interest' || 'buyer-assigned' || 'partner-changed' => RoutePaths.agentBuyerLeads,
    'dispatch' => RoutePaths.agentDispatch,
    'appointment' => RoutePaths.agentAppointments,
    'prospect' => RoutePaths.agentProspects,
    _ => null,
  };
}

/// Everything this person was told, newest first, the new ones marked. Opening it makes them read.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late Future<List<Map<String, dynamic>>> _future = _load();

  Future<List<Map<String, dynamic>>> _load() async {
    final dio = ApiClient.instance.dio;
    try {
      final data = (await dio.get('/api/notifications')).data as Map;
      // Not waited for: the list shows at once, and a failure only leaves the dot.
      dio.post('/api/notifications', data: {'at': data['at']}).then((_) => unreadNotifications.value = 0, onError: (_) => 0);
      return [for (final n in data['items'] as List) Map<String, dynamic>.from(n as Map)];
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final partner = context.watch<AgentAuthProvider?>()?.isLoggedIn == true;
    return Scaffold(
      appBar: const BackAppBar(title: Text('Notifications')),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () async => setState(() { _future = _load(); }),
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const BrandLoader();
            if (snap.hasError) {
              final e = snap.error;
              return ErrorView(
                message: e is ApiException ? errorMessageFor(e) : 'Could not load your notifications.',
                onRetry: () => setState(() { _future = _load(); }),
              );
            }
            final items = snap.data!;
            if (items.isEmpty) {
              return const EmptyState(icon: Icons.notifications_active_outlined, message: 'No notifications yet. Every new one is kept here.');
            }
            return ListView.separated(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              itemCount: items.length,
              separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
              itemBuilder: (context, i) => _card(items[i], partner),
            );
          },
        ),
      ),
    );
  }

  Widget _card(Map<String, dynamic> n, bool partner) {
    final location = notificationLocation(Map<String, dynamic>.from(n['data'] as Map? ?? const {}), partner: partner);
    final at = DateTime.tryParse('${n['createdAt']}');
    return AppCard(
      onTap: location == null ? null : () => context.push(location),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (n['read'] != true) ...[
            Semantics(
              label: 'New',
              child: Container(
                width: 10,
                height: 10,
                margin: const EdgeInsets.only(top: 6, right: AppSpacing.sm),
                decoration: const BoxDecoration(color: AppColors.error, shape: BoxShape.circle),
              ),
            ),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${n['title']}', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 2),
                Text('${n['body']}', style: Theme.of(context).textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.xs),
                if (at != null) Text(Formatters.dateTime(at), style: AppTextStyles.caption),
              ],
            ),
          ),
          if (location != null) const Icon(Icons.chevron_right, color: AppColors.textMuted),
        ],
      ),
    );
  }
}
