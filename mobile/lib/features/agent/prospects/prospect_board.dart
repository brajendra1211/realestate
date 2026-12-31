import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:flutter/services.dart';

import '../../../core/network/api_client.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../services/agent_work_service.dart' show workError;
import '../../../services/prospect_service.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/call_whatsapp_row.dart';
import '../../../core/widgets/slide_toggle.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../core/widgets/app_button.dart';

/// Leads & Invites: three columns (Channel Partner Joining, Property Rent Out, Property Sale). The partner adds a name
/// and mobile; it goes to the company's team, who contact the person by hand and write the status shown here. [compact] shows the five newest per column with a "See all" link (for the dashboard).
class ProspectBoard extends StatefulWidget {
  const ProspectBoard({super.key, this.compact = false, this.onSeeAll});

  final bool compact;
  final VoidCallback? onSeeAll;

  @override
  State<ProspectBoard> createState() => _ProspectBoardState();
}

class _ProspectBoardState extends State<ProspectBoard> {
  final _service = ProspectService(ApiClient.instance.dio);
  final _name = TextEditingController();
  final _phone = TextEditingController();
  int _tab = 0;
  List<Prospect>? _rows;
  String? _error;
  String? _loadError;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final rows = await _service.list();
      if (mounted) setState(() { _rows = rows; _loadError = null; });
    } catch (e) {
      if (mounted) setState(() { _loadError = workError(e); });
    }
  }

  Future<void> _add() async {
    final name = _name.text.trim();
    final phone = _phone.text.trim();
    if (name.length < 2 || phone.length != 10) {
      setState(() { _error = 'Enter the name and a 10-digit mobile number.'; });
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      await _service.add(kind: kProspectKinds[_tab].$1, name: name, phone: phone);
      _name.clear();
      _phone.clear();
      FocusScope.of(context).unfocus();
      await _load();
    } catch (e) {
      setState(() { _error = workError(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _markJoined(Prospect p) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Mark joined'),
        content: Text('Did ${p.name} join or post their property with another number?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Yes, joined')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _service.markJoined(p.id);
      await _load();
    } catch (e) {
      if (mounted) setState(() { _error = workError(e); });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final kind = kProspectKinds[_tab];
    final all = (_rows ?? const <Prospect>[]).where((r) => r.kind == kind.$1).toList();
    final shown = widget.compact ? all.take(5).toList() : all;

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SlideToggle(
            labels: [for (final k in kProspectKinds) k.$2],
            index: _tab,
            onChanged: (i) => setState(() { _tab = i; _error = null; }),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(kind.$3, style: t.bodySmall),
          const SizedBox(height: AppSpacing.sm),
          TextField(
            controller: _name,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Name', isDense: true),
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                  decoration: const InputDecoration(labelText: 'Mobile number', prefixText: '+91 ', isDense: true),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              AppButton(label: 'Add', icon: Icons.person_add_outlined, loading: _busy, onPressed: _add),
            ],
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: Text(_error!, style: t.bodySmall?.copyWith(color: AppColors.error)),
            ),
          const SizedBox(height: AppSpacing.sm),
          if (_rows == null && _loadError == null)
            const Padding(padding: EdgeInsets.all(AppSpacing.md), child: BrandLoader())
          else if (_loadError != null)
            TextButton(onPressed: _load, child: Text('$_loadError Tap to retry.'))
          else if (shown.isEmpty)
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Text('Nobody added here yet.', textAlign: TextAlign.center, style: t.bodySmall),
            )
          else
            for (final p in shown)
              Container(
                padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
                decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.border))),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(p.name, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w700, color: AppColors.textPrimary))),
                        if (p.statusInfo case final s?) StatusBadge(label: s.label, kind: BadgeKind.ofTone(s.tone)),
                      ],
                    ),
                    Text(p.phone, style: t.bodySmall?.copyWith(color: AppColors.primary)),
                    if (p.statusInfo case final s?) Text(s.reason, style: t.bodySmall),
                    if (p.invite case final text?)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.sm),
                        child: CallWhatsAppRow(phone: p.phone, text: text),
                      ),
                    Row(
                      children: [
                        Expanded(child: Text('Added ${Formatters.dateTime(p.createdAt)}', style: t.labelSmall)),
                        if (p.active) TextButton(onPressed: () => _markJoined(p), child: const Text('Mark joined')),
                      ],
                    ),
                  ],
                ),
              ),
          if (widget.compact && all.length > shown.length && widget.onSeeAll != null)
            TextButton(onPressed: widget.onSeeAll, child: Text('See all ${all.length}')),
        ],
      ),
    );
  }
}
