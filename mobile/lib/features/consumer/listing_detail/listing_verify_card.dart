import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_button.dart';
import '../../../providers/customer_auth_provider.dart';

/// Shown instead of the property details until the visitor gives a name and number and verifies the OTP.
/// No separate login page: it all happens inside this card, then [onVerified] reloads the listing.
class ListingVerifyCard extends StatefulWidget {
  const ListingVerifyCard({super.key, required this.onVerified});
  final VoidCallback onVerified;

  @override
  State<ListingVerifyCard> createState() => _ListingVerifyCardState();
}

class _ListingVerifyCardState extends State<ListingVerifyCard> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  bool _sent = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _otp.dispose();
    super.dispose();
  }

  String _msg(Object e) {
    if (e is ApiException) return e.code.contains(' ') ? e.code : errorMessageFor(e);
    return 'Something went wrong. Please try again.';
  }

  Future<void> _sendOtp() async {
    final name = _name.text.trim();
    final phone = _phone.text.trim();
    if (name.length < 2) {
      setState(() { _error = 'Please enter your name.'; });
      return;
    }
    if (phone.length != 10) {
      setState(() { _error = 'Enter a 10-digit mobile number.'; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<CustomerAuthProvider>().requestOtpFor('buyer', phone);
      if (mounted) setState(() { _sent = true; });
    } catch (e) {
      if (mounted) setState(() { _error = _msg(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _verify() async {
    if (_otp.text.trim().length < 4) {
      setState(() { _error = 'Enter the code we sent.'; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<CustomerAuthProvider>().verifyOtpFor(
            panel: 'buyer',
            identifier: _phone.text.trim(),
            otp: _otp.text.trim(),
            name: _name.text.trim(),
          );
      if (mounted) widget.onVerified();
    } catch (_) {
      if (mounted) setState(() { _error = 'That code isn\'t right. Check and try again.'; });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.primaryLight,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.lock_outline, color: AppColors.primary),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'Verify your number to see all the details of this property.',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          TextField(
            controller: _name,
            enabled: !_sent,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Your name', prefixIcon: Icon(Icons.person_outline)),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(
            controller: _phone,
            enabled: !_sent,
            keyboardType: TextInputType.phone,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
            decoration: const InputDecoration(labelText: 'Mobile number', prefixText: '+91 ', prefixIcon: Icon(Icons.call_outlined)),
          ),
          if (_sent) ...[
            const SizedBox(height: AppSpacing.sm),
            TextField(
              controller: _otp,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
              decoration: const InputDecoration(labelText: 'Enter OTP', prefixIcon: Icon(Icons.lock_outline)),
            ),
          ],
          if (_error != null) ...[
            const SizedBox(height: AppSpacing.sm),
            Text(_error!, style: const TextStyle(color: AppColors.error)),
          ],
          const SizedBox(height: AppSpacing.md),
          AppButton(
            label: _sent ? 'Verify & show details' : 'Send OTP',
            expand: true,
            loading: _busy,
            onPressed: _busy ? null : (_sent ? _verify : _sendOtp),
          ),
          if (_sent)
            TextButton(
              onPressed: _busy ? null : () => setState(() { _sent = false; _otp.clear(); _error = null; }),
              child: const Text('Change number'),
            ),
        ],
      ),
    );
  }
}
