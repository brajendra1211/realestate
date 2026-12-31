import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../providers/agent_auth_provider.dart';
import '../../providers/customer_auth_provider.dart';
import '../network/api_client.dart';
import '../router/route_paths.dart';
import '../theme/app_colors.dart';

/// How many notifications are new. Asked again when a main tab opens, when the app comes back and when a push arrives.
final ValueNotifier<int> unreadNotifications = ValueNotifier(0);

Future<void> refreshUnreadNotifications() async {
  try {
    final res = await ApiClient.instance.dio.get('/api/notifications', queryParameters: {'count': 1});
    unreadNotifications.value = ((res.data as Map)['unread'] as num).toInt();
  } catch (_) {
    // No internet, or a server without notifications: the dot stays as it is.
  }
}

/// The bell at the top of every main tab, with a red dot while something is new. Nothing for somebody signed out.
class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key});

  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> with WidgetsBindingObserver {
  String? _who;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _who != null) refreshUnreadNotifications();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final partner = context.watch<AgentAuthProvider?>();
    final customer = context.watch<CustomerAuthProvider?>();
    final who = partner?.isLoggedIn == true
        ? partner!.userId ?? 'partner'
        : customer?.status == CustomerAuthStatus.loggedIn
            ? customer!.userId ?? 'customer'
            : null;
    if (who == _who) return;
    _who = who;
    if (who != null) refreshUnreadNotifications();
  }

  @override
  Widget build(BuildContext context) {
    if (_who == null) return const SizedBox.shrink();
    return ValueListenableBuilder<int>(
      valueListenable: unreadNotifications,
      builder: (context, unread, _) => IconButton(
        icon: Badge(
          isLabelVisible: unread > 0,
          smallSize: 10,
          backgroundColor: AppColors.error,
          child: const Icon(Icons.notifications_active_outlined),
        ),
        tooltip: unread > 0 ? 'Notifications, $unread new' : 'Notifications',
        onPressed: () => context.push(RoutePaths.notifications),
      ),
    );
  }
}
