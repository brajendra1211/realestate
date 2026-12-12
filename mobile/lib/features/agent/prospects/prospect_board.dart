import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/network/api_client.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../services/agent_work_service.dart' show workError;
import '../../../services/prospect_service.dart';

/// Leads & Invites: three columns (Channel Partner Joining, Property Rent Out, Property Sale). The partner adds a name
/// and mobile; the company messages that number on the admin's schedule until the person joins or the partner presses
/// "Mark Joined / Stop Shoot". [compact] shows the five newest per column with a "See all" link (for the dashboard).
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

  Future<void> _stop(Prospect p) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Mark Joined / Stop Shoot'),
        content: Text('Mark ${p.name} as joined and stop all their messages?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Yes, stop')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await _service.stop(p.id);
      await _load();
    } catch (e) {
      if (mounted) setState(() { _error = workError(e); });
    }
  }

  String _when(DateTime d) {
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
    return '${d.day} ${m[d.month - 1]}, $h:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'am' : 'pm'}';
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
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(AppRadius.md)),
            child: Row(
              children: [
                for (var i = 0; i < kProspectKinds.length; i++)
                  Expanded(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                      onTap: () => setState(() { _tab = i; _error = null; }),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
                        decoration: BoxDecoration(
                          color: _tab == i ? AppColors.surface : Colors.transparent,
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                          boxShadow: _tab == i ? [BoxShadow(color: Colors.black.withValues(alpha: 0.06), blurRadius: 6)] : null,
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          kProspectKinds[i].$2,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: t.bodySmall?.copyWith(
                            fontWeight: FontWeight.w800,
                            color: _tab == i ? AppColors.primary : AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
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
              FilledButton.icon(
                onPressed: _busy ? null : _add,
                icon: _busy
                    ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.person_add_outlined, size: 18),
                label: const Text('Add'),
              ),
            ],
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: Text(_error!, style: t.bodySmall?.copyWith(color: AppColors.error)),
            ),
          const SizedBox(height: AppSpacing.sm),
          if (_rows == null && _loadError == null)
            const Padding(padding: EdgeInsets.all(AppSpacing.md), child: Center(child: CircularProgressIndicator()))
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
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.name, style: t.bodyMedium?.copyWith(fontWeight: FontWeight.w700, color: AppColors.textPrimary)),
                          Text(p.phone, style: t.bodySmall?.copyWith(color: AppColors.primary)),
                          Text(
                            '${p.sent}/${p.total} messages sent${p.active && p.nextAt != null ? ' · next ${_when(p.nextAt!)}' : ''}',
                            style: t.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    if (p.active)
                      OutlinedButton.icon(
                        onPressed: () => _stop(p),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.error,
                          side: BorderSide(color: AppColors.error.withValues(alpha: 0.4)),
                          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
                          visualDensity: VisualDensity.compact,
                        ),
                        icon: const Icon(Icons.cancel_outlined, size: 16),
                        label: const Text('Mark Joined /\nStop Shoot', textAlign: TextAlign.center, style: TextStyle(fontSize: 11, height: 1.1)),
                      )
                    else
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.success.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.check_circle, size: 14, color: AppColors.success),
                            const SizedBox(width: 4),
                            Text(
                              p.status == 'JOINED' ? (p.stopReason == 'AUTO_MATCH' ? 'Joined (auto)' : 'Joined') : 'Stopped',
                              style: t.bodySmall?.copyWith(color: AppColors.success, fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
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
