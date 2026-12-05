import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_client.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/utils/location_helper.dart';
import '../../core/utils/property_type_options.dart';
import '../../core/utils/validators.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/widgets/form_error_banner.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/otp_service.dart';
import '../../services/owner_service.dart';

/// Sell / Rent Out, step 1: name and mobile number, WhatsApp OTP, then the buzzer rings the partners
/// near the owner (5 km, then 10, then 15). No plan, no payment and no property details here: the partner
/// who accepts visits and fills in everything, and the owner pays only after the partner has verified it.
class OwnerStartScreen extends StatefulWidget {
  const OwnerStartScreen({super.key, this.initialPurpose, this.city, this.locality, this.propertyType});

  final String? city;
  final String? locality;
  final String? propertyType;

  /// 'RENT' (Rent Out) or 'SELL', preset from the home screen tabs.
  final String? initialPurpose;

  @override
  State<OwnerStartScreen> createState() => _OwnerStartScreenState();
}

class _OwnerStartScreenState extends State<OwnerStartScreen> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  late final OwnerService _service = OwnerService(ApiClient.instance.dio);
  late final String _purpose = widget.initialPurpose == 'SELL' ? 'SELL' : 'RENT';

  bool _signedIn = false;
  bool _otpSent = false;
  bool _verified = false;
  String? _proof;
  bool _busy = false;
  int _cooldown = 0;
  Timer? _ticker;
  String? _error;
  bool get _sell => _purpose == 'SELL';

  @override
  void initState() {
    super.initState();
    final auth = context.read<CustomerAuthProvider>();
    _signedIn = auth.isOwner;
    if (_signedIn) {
      _name.text = auth.name ?? '';
      _phone.text = auth.phone ?? '';
    }
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _name.dispose();
    _phone.dispose();
    _otp.dispose();
    super.dispose();
  }

  Future<void> _sendOtp() async {
    final bad = Validators.required(_name.text, label: 'Name') ?? Validators.mobile10(_phone.text);
    if (bad != null) {
      setState(() { _error = bad; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _service.sendStartOtp(_phone.text.trim());
      if (!mounted) return;
      setState(() {
        _otpSent = true;
        _cooldown = 30;
      });
      _ticker?.cancel();
      _ticker = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted || _cooldown <= 1) {
          t.cancel();
          if (mounted) setState(() { _cooldown = 0; });
          return;
        }
        setState(() { _cooldown -= 1; });
      });
    } catch (e) {
      if (mounted) setState(() { _error = ownerErrorMessage(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _verifyOtp() async {
    if (_otp.text.trim().length != 6) {
      setState(() { _error = 'Enter the 6-digit OTP.'; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final proof = await OtpService(ApiClient.instance.dio).verifyPhone(_phone.text.trim(), _otp.text.trim());
      if (mounted) {
        setState(() {
          _verified = true;
          _proof = proof;
        });
      }
    } catch (e) {
      if (mounted) setState(() { _error = ownerErrorMessage(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _start() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final pos = await getCurrentLocation();
      if (pos == null) {
        setState(() { _error = 'Please turn on location. We use it to find partners near your property.'; });
        return;
      }
      await _service.startRequest(
        name: _name.text.trim(),
        phone: _phone.text.trim(),
        purpose: _purpose,
        latitude: pos.latitude,
        longitude: pos.longitude,
        phoneProof: _signedIn ? null : _proof,
        city: widget.city,
        locality: widget.locality,
        propertyType: widget.propertyType,
      );
      if (!mounted) return;
      await context.read<CustomerAuthProvider>().restoreSession();
      if (mounted) context.go(RoutePaths.ownerStatus);
    } catch (e) {
      if (mounted) setState(() { _error = ownerErrorMessage(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  String _typeLabel(String? v) {
    for (final t in kPropertyTypeOptions) {
      if (t.$2 == v) return t.$1;
    }
    return 'Property';
  }

  @override
  Widget build(BuildContext context) {
    final ready = _signedIn || _verified;
    return Scaffold(
      appBar: BackAppBar(title: Text(_sell ? 'Sell your property' : 'Rent out your property')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm + 2),
              decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
              child: Row(
                children: [
                  const Icon(Icons.add_home_work_rounded, color: AppColors.primary),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      '${_sell ? 'Sell' : 'Rent out'} · ${_typeLabel(widget.propertyType)}${[widget.locality, widget.city].where((e) => e != null && e.isNotEmpty).isEmpty ? '' : ' · ${[widget.locality, widget.city].where((e) => e != null && e.isNotEmpty).join(', ')}'}',
                      style: AppTextStyles.bodyBold,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              _signedIn
                  ? 'Welcome back. Tap start and we will ring partners near you.'
                  : 'Enter your name and mobile number. We will send an OTP on WhatsApp, then ring the partners near you.',
              style: AppTextStyles.body,
            ),
            const SizedBox(height: AppSpacing.md),
            if (_error != null) ...[FormErrorBanner(message: _error!), const SizedBox(height: AppSpacing.md)],
            if (!_signedIn) ...[
              TextField(
                controller: _name,
                enabled: !_verified,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(labelText: 'Your name'),
              ),
              const SizedBox(height: AppSpacing.md),
              TextField(
                controller: _phone,
                enabled: !_verified,
                keyboardType: TextInputType.phone,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                decoration: InputDecoration(labelText: 'Mobile number', prefixText: '+91 ', suffixIcon: _verified ? const Icon(Icons.verified, color: AppColors.success) : null),
              ),
              const SizedBox(height: AppSpacing.md),
              if (!_verified && !_otpSent)
                AppButton(label: 'Send OTP on WhatsApp', icon: Icons.sms_outlined, loading: _busy, expand: true, onPressed: _busy ? null : _sendOtp)
              else if (!_verified) ...[
                TextField(
                  controller: _otp,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
                  decoration: const InputDecoration(labelText: 'OTP', counterText: ''),
                ),
                const SizedBox(height: AppSpacing.sm),
                AppButton(label: 'Verify OTP', icon: Icons.verified_outlined, loading: _busy, expand: true, onPressed: _busy ? null : _verifyOtp),
                TextButton(
                  onPressed: _busy || _cooldown > 0 ? null : _sendOtp,
                  child: Text(_cooldown > 0 ? 'Resend OTP in ${_cooldown}s' : 'Resend OTP'),
                ),
              ] else
                Text('Number verified.', style: AppTextStyles.body.copyWith(color: AppColors.success, fontWeight: FontWeight.w700)),
              const SizedBox(height: AppSpacing.md),
            ],
            AppButton(
              label: _sell ? 'Start selling' : 'Start renting out',
              icon: Icons.add_home_work_rounded,
              loading: _busy && ready,
              expand: true,
              onPressed: ready && !_busy ? _start : null,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              'What happens next: a verified partner within 5 km is buzzed, then 10 km, then 15 km. The first to accept visits you, adds all the property details and verifies with your OTP. You pay only after that, and your property goes live.',
              style: AppTextStyles.caption,
            ),
          ],
        ),
      ),
    );
  }
}
