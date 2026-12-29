import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/widgets/back_app_bar.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/auth_header.dart';
import '../../../core/widgets/form_section.dart';
import '../../../providers/agent_auth_provider.dart';
import '../../../providers/customer_auth_provider.dart';
import '../../../core/widgets/blink_error.dart';
import '../../../core/theme/app_text_styles.dart';

// Matches the OTP provider's own per-number resend window — resending
// sooner than this fails server-side (502), which read as "login is
// broken" rather than a cooldown. Counting down locally avoids that call
// entirely until it would succeed.
const _resendCooldown = Duration(seconds: 60);

class BuyerVerifyScreen extends StatefulWidget {
  const BuyerVerifyScreen({
    super.key,
    required this.identifier,
    required this.channel,
    this.from,
    this.panel = 'buyer',
    this.name,
  });

  /// Typed on the sign-in screen; saved on the account if it has no name yet.
  final String? name;

  final String identifier;
  final String channel;
  final String? from;

  /// 'buyer' or 'owner': which panel's one-time code is being checked.
  final String panel;

  @override
  State<BuyerVerifyScreen> createState() => _BuyerVerifyScreenState();
}

class _BuyerVerifyScreenState extends State<BuyerVerifyScreen> {
  final _formKey = GlobalKey<FormState>();
  final _otpController = TextEditingController();
  bool _submitting = false;
  bool _resending = false;
  String? _errorMessage;
  int _tick = 0;
  Timer? _cooldownTimer;
  int _secondsLeft = _resendCooldown.inSeconds;

  @override
  void initState() {
    super.initState();
    _startCooldown();
  }

  void _startCooldown() {
    setState(() {
      _secondsLeft = _resendCooldown.inSeconds;
    });
    _cooldownTimer?.cancel();
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return;
      if (_secondsLeft <= 1) {
        timer.cancel();
        setState(() {
          _secondsLeft = 0;
        });
      } else {
        setState(() => _secondsLeft -= 1);
      }
    });
  }

  @override
  void dispose() {
    _otpController.dispose();
    _cooldownTimer?.cancel();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _errorMessage = null;
    });
    try {
      final customerAuth = context.read<CustomerAuthProvider>();
      await customerAuth.verifyOtpFor(
        panel: widget.panel,
        identifier: widget.identifier,
        otp: _otpController.text.trim(),
        name: widget.name,
      );
      if (!mounted) return;

      // One OTP works for every role (the server-side provider matches
      // whichever existing account owns this phone/email, or creates a new
      // buyer) — so route to the right home base instead of making the
      // person pick their role up front.
      switch (customerAuth.role) {
        case 'AGENT':
          // AgentAuthProvider gates /agent/* separately from this provider
          // (see its own isLoggedIn doc comment) — it needs its own refresh
          // before the router will let this navigation through.
          await context.read<AgentAuthProvider>().restoreSession();
          if (!mounted) return;
          context.go(RoutePaths.agentDashboard);
          break;
        case 'INVESTOR':
          context.go(RoutePaths.investorDashboard);
          break;
        case 'OWNER':
          // Owners have their own screen; the buyer dashboard is gated to
          // buyers only and would bounce them straight back to sign-in.
          context.go(RoutePaths.ownerStatus);
          break;
        default:
          context.go(widget.from ?? RoutePaths.buyerDashboard);
      }
    } on ApiException catch (_) {
      setState(() {
        _errorMessage = 'That code isn\'t right — check and try again.';
        _tick++;
      });
    } finally {
      if (mounted)
        setState(() {
          _submitting = false;
        });
    }
  }

  Future<void> _resend() async {
    if (_secondsLeft > 0) return;
    setState(() {
      _resending = true;
    });
    try {
      final customerAuth = context.read<CustomerAuthProvider>();
      await customerAuth.requestOtpFor(widget.panel, widget.identifier);
      if (!mounted) return;
      _startCooldown();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('New code sent.')));
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted)
        setState(() {
          _resending = false;
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    final via = widget.channel == 'EMAIL' ? 'email' : 'WhatsApp';
    final canResend = _secondsLeft == 0 && !_resending;
    return Scaffold(
      appBar: const BackAppBar.logo(),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          child: Form(
            key: _formKey,
            child: LayoutBuilder(
              builder: (context, constraints) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: IntrinsicHeight(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AuthHeader(
                          title: 'Enter your code',
                          subtitle:
                              'We sent a 6-digit code via $via to ${widget.identifier}.',
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        FormSection(
                          title: 'One-time code',
                          children: [
                            BlinkError(
                              trigger: _tick,
                              child: TextFormField(
                                forceErrorText: _errorMessage,
                                controller: _otpController,
                                keyboardType: TextInputType.number,
                                autofocus: true,
                                style: AppTextStyles.h1.copyWith(fontWeight: FontWeight.w600, letterSpacing: 6),
                                decoration: const InputDecoration(
                                  labelText: 'OTP',
                                  prefixIcon: Icon(Icons.password_outlined),
                                  counterText: '',
                                ),
                                maxLength: 6,
                                validator: (v) =>
                                    Validators.required(v, label: 'OTP'),
                                onFieldSubmitted: (_) => _submit(),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.xl),
                        AppButton(
                          label: 'Verify & continue',
                          expand: true,
                          loading: _submitting,
                          onPressed: _submit,
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Center(
                          child: _resending
                              ? const Padding(
                                  padding: EdgeInsets.symmetric(
                                    vertical: AppSpacing.sm,
                                  ),
                                  child: SizedBox(
                                    height: 16,
                                    width: 16,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                )
                              : TextButton(
                                  onPressed: canResend ? _resend : null,
                                  child: Text(
                                    canResend
                                        ? 'Resend code'
                                        : 'Resend code in ${_secondsLeft}s',
                                    style: TextStyle(
                                      color: canResend
                                          ? AppColors.primary
                                          : AppColors.textMuted,
                                    ),
                                  ),
                                ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
