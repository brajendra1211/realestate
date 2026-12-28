import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/appointment.dart';
import '../../../services/agent_appointments_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/utils/formatters.dart';

class AgentAppointmentsScreen extends StatefulWidget {
  const AgentAppointmentsScreen({super.key});

  @override
  State<AgentAppointmentsScreen> createState() => _AgentAppointmentsScreenState();
}

class _AgentAppointmentsScreenState extends State<AgentAppointmentsScreen> {
  late final AgentAppointmentsService _service;
  late Future<List<Appointment>> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentAppointmentsService(ApiClient.instance.dio);
    _future = _service.getAppointments();
  }

  BadgeKind _statusKind(String status) => switch (status) {
        'COMPLETED' => BadgeKind.success,
        'NO_SHOW' || 'CANCELLED' => BadgeKind.danger,
        _ => BadgeKind.warning,
      };

  Future<void> _act(String id, String action) async {
    try {
      await _service.markAction(id, action);
      if (!mounted) return;
      setState(() { _future = _service.getAppointments(); });
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Appointments')),
      body: RefreshIndicator(
        onRefresh: () async => setState(() { _future = _service.getAppointments(); }),
        child: FutureBuilder<List<Appointment>>(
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
                onRetry: () => setState(() { _future = _service.getAppointments(); }),
              );
            }
            final appointments = snapshot.data ?? [];
            if (appointments.isEmpty) {
              return const EmptyState(
                message: 'No appointments scheduled yet.',
                icon: Icons.event_available_outlined,
              );
            }
            return ListView.builder(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              itemCount: appointments.length,
              itemBuilder: (context, index) {
                final appt = appointments[index];
                return InfoCard(
                  icon: Icons.event_outlined,
                  title: appt.buyerName ?? appt.bookingCode,
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      StatusBadge(label: appt.status, kind: _statusKind(appt.status)),
                      if (appt.status == 'SCHEDULED')
                        PopupMenuButton<String>(
                          onSelected: (action) => _act(appt.id, action),
                          itemBuilder: (context) => const [
                            PopupMenuItem(value: 'complete', child: Text('Mark complete')),
                            PopupMenuItem(value: 'cancel', child: Text('Cancel')),
                          ],
                        ),
                    ],
                  ),
                  facts: [
                    (Icons.event_available_outlined, Formatters.dateTime(appt.scheduledAt)),
                    (Icons.location_on_outlined, appt.area),
                    (Icons.badge_outlined, appt.masterId),
                    (Icons.info_outline, appt.statusReason),
                  ],
                  actions: [
                    if ((appt.buyerPhone ?? '').isNotEmpty)
                      AppButton(
                        label: 'Call ${appt.buyerPhone}',
                        icon: Icons.call,
                        variant: AppButtonVariant.secondary,
                        onPressed: () => launchUrl(Uri.parse('tel:${appt.buyerPhone}')),
                      ),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }
}
