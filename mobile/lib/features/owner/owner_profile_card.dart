import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/widgets/app_avatar.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/form_error_banner.dart';
import '../../core/widgets/place_field.dart';
import '../../services/owner_service.dart';

/// "My details" at the top of My property: who is signed in, with an Edit button.
class OwnerProfileCard extends StatefulWidget {
  const OwnerProfileCard({super.key});

  @override
  State<OwnerProfileCard> createState() => _OwnerProfileCardState();
}

class _OwnerProfileCardState extends State<OwnerProfileCard> {
  Map<String, dynamic>? _me;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await ApiClient.instance.dio.get('/api/me/profile');
      if (mounted) {
        setState(() {
          _me = Map<String, dynamic>.from(res.data as Map);
          _failed = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() { _failed = true; });
    }
  }

  Future<void> _edit() async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _EditSheet(me: _me!),
    );
    if (saved == true) await _load();
  }

  String _since(String? iso) {
    final d = DateTime.tryParse(iso ?? '')?.toLocal();
    if (d == null) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return '${d.day} ${months[d.month - 1]} ${d.year}';
  }

  Widget _line(IconData icon, String label, String value) => Padding(
        padding: const EdgeInsets.only(top: AppSpacing.sm),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 18, color: AppColors.textMuted),
            const SizedBox(width: AppSpacing.sm),
            SizedBox(width: 96, child: Text(label, style: AppTextStyles.caption)),
            Expanded(child: Text(value, style: AppTextStyles.bodyBold)),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final me = _me;
    if (me == null) {
      return _failed
          ? TextButton(onPressed: _load, child: const Text('Could not load your details. Tap to try again.'))
          : const LinearProgressIndicator(color: AppColors.primary);
    }
    String text(String key) => (me[key] as String?)?.trim().isNotEmpty == true ? me[key] as String : 'Not added';
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              AppAvatar(name: '${me['name']}'),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text('${me['name']}', style: AppTextStyles.h3)),
              TextButton.icon(onPressed: _edit, icon: const Icon(Icons.edit_note), label: const Text('Edit')),
            ],
          ),
          _line(Icons.call_outlined, 'Mobile', text('phone')),
          _line(Icons.mail_outline, 'Email', text('email')),
          _line(Icons.place_outlined, 'Address', text('address')),
          _line(Icons.event_outlined, 'Member since', _since(me['memberSince'] as String?)),
          _line(Icons.home_work_outlined, 'Properties', '${me['properties'] ?? 0}'),
        ],
      ),
    );
  }
}

class _EditSheet extends StatefulWidget {
  const _EditSheet({required this.me});
  final Map<String, dynamic> me;

  @override
  State<_EditSheet> createState() => _EditSheetState();
}

class _EditSheetState extends State<_EditSheet> {
  late final _name = TextEditingController(text: widget.me['name'] as String? ?? '');
  late final _email = TextEditingController(text: widget.me['email'] as String? ?? '');
  late final _address = TextEditingController(text: widget.me['address'] as String? ?? '');
  final _place = PlacePick();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _address.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ApiClient.instance.dio.put('/api/me/profile', data: {'name': _name.text, 'email': _email.text, 'address': _address.text});
      if (mounted) Navigator.of(context).pop(true);
    } on DioException catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = ownerErrorMessage(ApiException.fromDioError(e));
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.md, AppSpacing.md, MediaQuery.of(context).viewInsets.bottom + AppSpacing.md),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Edit my details', style: AppTextStyles.h3),
            const SizedBox(height: AppSpacing.md),
            if (_error != null) ...[FormErrorBanner(message: _error!), const SizedBox(height: AppSpacing.sm)],
            TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Name')),
            const SizedBox(height: AppSpacing.sm),
            TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
            const SizedBox(height: AppSpacing.sm),
            PlaceField(controller: _address, pick: _place, whole: true, decoration: const InputDecoration(labelText: 'Address')),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'Save', expand: true, loading: _saving, onPressed: _saving ? null : _save),
          ],
        ),
      ),
    );
  }
}
