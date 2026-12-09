import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/budget_options.dart';
import '../../../core/utils/location_helper.dart';
import '../../../core/utils/property_type_options.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/change_partner_dialog.dart';
import '../../../models/dispatch_status.dart';
import '../../../services/buyer_dispatch_service.dart';
import '../../../core/widgets/back_app_bar.dart';

/// Uber-style "get me an agent now" flow. Polls the dispatch's status every
/// 4s while searching — the same lightweight REST-polling stand-in for
/// realtime updates used by `broadcast_detail_chat_screen.dart`.
class DispatchRequestScreen extends StatefulWidget {
  const DispatchRequestScreen({super.key, this.purpose = 'RENT', this.initialPropertyType, this.initialMin, this.initialMax});

  final int? initialMin;
  final int? initialMax;

  final String? initialPropertyType;

  /// 'RENT' goes to nearby partners; 'BUY' goes only to the company's admin desk.
  final String purpose;

  @override
  State<DispatchRequestScreen> createState() => _DispatchRequestScreenState();
}

class _DispatchRequestScreenState extends State<DispatchRequestScreen> {
  late final BuyerDispatchService _service;
  Timer? _pollTimer;
  bool _requesting = false;
  String? _errorMessage;
  String? _dispatchId;
  DispatchStatus? _status;
  bool _changing = false;
  bool _sentToTeam = false; // BUY: handed to the admin team, no partner search
  int? _bhk;
  late String? _propertyType = widget.initialPropertyType;
  late int? _minBudget = widget.initialMin;
  late int? _maxBudget = widget.initialMax;
  final _society = TextEditingController();

  bool get _isBuy => widget.purpose == 'BUY';

  List<int> get _steps => budgetSteps(rent: !_isBuy);

  @override
  void initState() {
    super.initState();
    _service = BuyerDispatchService(ApiClient.instance.dio);
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _society.dispose();
    super.dispose();
  }

  Future<void> _request() async {
    setState(() {
      _requesting = true;
      _errorMessage = null;
    });
    try {
      final position = await getCurrentLocation();
      if (position == null) {
        setState(() => _errorMessage =
            'Location is required to find nearby channel partners. Please enable location access and try again.');
        return;
      }
      final id = await _service.requestDispatch(
        position.latitude,
        position.longitude,
        purpose: widget.purpose,
        bhk: propertyTypeHasBhk(_propertyType) ? _bhk : null,
        budgetMin: _minBudget,
        budgetMax: _maxBudget,
        budgetLabel: budgetLabelFor(_minBudget, _maxBudget, rent: !_isBuy),
        societyName: _society.text.trim(),
        propertyType: _propertyType,
      );
      if (!mounted) return;
      if (_isBuy) {
        // Buy requirements never go to partners: the admin team calls the customer.
        setState(() { _sentToTeam = true; });
        return;
      }
      setState(() { _dispatchId = id; });
      _pollStatus();
      _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _pollStatus());
    } on ApiException catch (e) {
      setState(() { _errorMessage = errorMessageFor(e); });
    } finally {
      if (mounted) setState(() { _requesting = false; });
    }
  }

  Future<void> _pollStatus() async {
    if (_dispatchId == null) return;
    try {
      final status = await _service.getStatus(_dispatchId!);
      if (!mounted) return;
      setState(() { _status = status; });
      if (status.status != 'SEARCHING') _pollTimer?.cancel();
    } catch (_) {
      // Silently retried on the next tick.
    }
  }

  Future<void> _changePartner() async {
    final id = _dispatchId;
    if (id == null) return;
    final reason = await askChangePartnerReason(context);
    if (reason == null || !mounted) return;
    setState(() { _changing = true; });
    try {
      await _service.changePartner(id, reason);
      if (!mounted) return;
      // Back to searching: poll again until another partner accepts.
      _pollTimer?.cancel();
      _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _pollStatus());
      await _pollStatus();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _changing = false; });
    }
  }

  Future<void> _cancel() async {
    if (_dispatchId == null) return;
    try {
      await _service.cancel(_dispatchId!);
    } on ApiException catch (_) {
      // Already matched/expired server-side — the next poll will reflect it.
    } finally {
      _pollTimer?.cancel();
      if (mounted) {
        setState(() {
          _dispatchId = null;
          _status = null;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: Text(_isBuy ? 'Post your Buy requirement' : 'Post your Rent requirement')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          child: Center(child: _buildBody()),
        ),
      ),
    );
  }

  Widget _budgetField(String label, int? value, void Function(int?) set, bool Function(int) allowed) {
    final options = _steps.where(allowed).toList();
    return DropdownButtonFormField<int?>(
      key: ValueKey('$label-$value-${options.length}'),
      initialValue: options.contains(value) ? value : null,
      isExpanded: true,
      decoration: InputDecoration(labelText: _isBuy ? '$label budget' : '$label rent / month'),
      items: [
        DropdownMenuItem<int?>(value: null, child: Text(label == 'Min' ? 'No min' : 'No max')),
        for (final o in options) DropdownMenuItem<int?>(value: o, child: Text(formatBudget(o, rent: !_isBuy))),
      ],
      onChanged: (v) => setState(() { set(v); }),
    );
  }

  Widget _buildBody() {
    final status = _status;
    if (_sentToTeam) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.check_circle, size: 64, color: AppColors.success),
          const SizedBox(height: AppSpacing.lg),
          Text('Requirement registered', style: Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'Our Headquarters Deal Team has your Buy requirement. A Property Expert will call you shortly with the best verified options.',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.xl),
          AppButton(label: 'Done', onPressed: () => Navigator.of(context).pop()),
        ],
      );
    }
    if (status == null) {
      return SingleChildScrollView(child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.travel_explore, size: 64, color: AppColors.primary),
          const SizedBox(height: AppSpacing.lg),
          Text(
            _isBuy
                ? 'Tell us what you want to buy. Our Property Expert team will call you with verified options.'
                : 'We\'ll match you with the nearest available channel partner — first to respond gets you.',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.lg),
          TextField(
            controller: _society,
            decoration: const InputDecoration(labelText: 'Location (city, locality, society)', prefixIcon: Icon(Icons.place)),
          ),
          const SizedBox(height: AppSpacing.md),
          DropdownButtonFormField<String?>(
            initialValue: _propertyType,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Property type'),
            items: [
              const DropdownMenuItem(value: null, child: Text('Any type')),
              for (final t in kPropertyTypeOptions) DropdownMenuItem(value: t.$2, child: Text(t.$1)),
            ],
            onChanged: (v) => setState(() { _propertyType = v; }),
          ),
          if (propertyTypeHasBhk(_propertyType)) ...[
          const SizedBox(height: AppSpacing.md),
          DropdownButtonFormField<int?>(
            initialValue: _bhk,
            decoration: const InputDecoration(labelText: 'BHK'),
            items: const [
              DropdownMenuItem(value: null, child: Text('Any BHK')),
              DropdownMenuItem(value: 1, child: Text('1 BHK')),
              DropdownMenuItem(value: 2, child: Text('2 BHK')),
              DropdownMenuItem(value: 3, child: Text('3 BHK')),
              DropdownMenuItem(value: 4, child: Text('4 BHK')),
              DropdownMenuItem(value: 5, child: Text('5 BHK')),
              DropdownMenuItem(value: 6, child: Text('6+ BHK')),
            ],
            onChanged: (v) => setState(() { _bhk = v; }),
          ),
          ],
          const SizedBox(height: AppSpacing.md),
          Row(
            children: [
              Expanded(child: _budgetField('Min', _minBudget, (v) => _minBudget = v, (o) => _maxBudget == null || o < _maxBudget!)),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: _budgetField('Max', _maxBudget, (v) => _maxBudget = v, (o) => _minBudget == null || o > _minBudget!)),
            ],
          ),
          if (_errorMessage != null) ...[
            const SizedBox(height: AppSpacing.md),
            Text(
              _errorMessage!,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.error),
            ),
          ],
          const SizedBox(height: AppSpacing.xl),
          AppButton(
            label: _isBuy ? 'Submit Buy requirement' : 'Find me a channel partner',
            loading: _requesting,
            onPressed: _request,
          ),
        ],
      ));
    }

    switch (status.status) {
      case 'MATCHED':
        final agent = status.acceptedAgent;
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 64, color: AppColors.success),
            const SizedBox(height: AppSpacing.lg),
            Text('Matched!', style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: AppSpacing.sm),
            if (agent != null) ...[
              Text(
                [agent.shopName, agent.agentCode].where((s) => s != null).join(' · '),
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              if (agent.phone != null) Text(agent.phone!),
            ],
            const SizedBox(height: AppSpacing.xl),
            if (agent?.phone != null) ...[
              AppButton(
                label: 'Call partner',
                icon: Icons.call_outlined,
                expand: true,
                onPressed: () => launchUrl(Uri(scheme: 'tel', path: agent!.phone)),
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // The partner accepted but is not coming or not answering: ask for another one (a reason is needed).
            AppButton(
              label: 'Change partner',
              icon: Icons.person_search_outlined,
              variant: AppButtonVariant.secondary,
              expand: true,
              loading: _changing,
              onPressed: _changing ? null : _changePartner,
            ),
            const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: 'Done',
              variant: AppButtonVariant.secondary,
              expand: true,
              onPressed: () => Navigator.of(context).pop(),
            ),
          ],
        );
      case 'EXPIRED':
      case 'CANCELLED':
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.info_outline, size: 64, color: AppColors.textMuted),
            const SizedBox(height: AppSpacing.lg),
            Text(
              status.status == 'CANCELLED'
                  ? 'Request cancelled.'
                  : 'No channel partner responded in time.',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.xl),
            AppButton(
              label: 'Try again',
              onPressed: () => setState(() {
                _status = null;
                _dispatchId = null;
              }),
            ),
          ],
        );
      default: // SEARCHING
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircularProgressIndicator(color: AppColors.primary),
            const SizedBox(height: AppSpacing.lg),
            Text(
              'Searching within ${status.currentRadiusKm}km · batch ${status.currentBatch}...',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.xl),
            AppButton(
              label: 'Cancel',
              variant: AppButtonVariant.secondary,
              onPressed: _cancel,
            ),
          ],
        );
    }
  }
}
