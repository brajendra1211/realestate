import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/widgets/with_amount_words.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/form_section.dart';
import '../../../models/broadcast.dart';
import '../../../services/agent_broadcast_service.dart';
import '../../../core/widgets/back_app_bar.dart';

class BroadcastCreateScreen extends StatefulWidget {
  const BroadcastCreateScreen({super.key});

  @override
  State<BroadcastCreateScreen> createState() => _BroadcastCreateScreenState();
}

class _BroadcastCreateScreenState extends State<BroadcastCreateScreen> {
  final _formKey = GlobalKey<FormState>();
  final _societyController = TextEditingController();
  final _budgetMinController = TextEditingController();
  final _budgetMaxController = TextEditingController();
  late final AgentBroadcastService _service;

  int _radiusKm = Broadcast.radii.first;
  String? _flatSize;
  String _txnType = 'BUY';
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _service = AgentBroadcastService(ApiClient.instance.dio);
  }

  @override
  void dispose() {
    _societyController.dispose();
    _budgetMinController.dispose();
    _budgetMaxController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _submitting = true; });
    try {
      await _service.create(
        radiusKm: _radiusKm,
        society: _societyController.text.trim().isEmpty ? null : _societyController.text.trim(),
        flatSize: _flatSize!,
        txnType: _txnType,
        budgetMin: int.parse(_budgetMinController.text.trim()),
        budgetMax: int.parse(_budgetMaxController.text.trim()),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _submitting = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('New B2B Requirement')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.screenH),
          child: Form(
            key: _formKey,
            child: ListView(
              children: [
                FormSection(
                  title: 'Requirement',
                  subtitle: 'Every channel partner in the radius sees it and gets a notification.',
                  children: [
                    DropdownButtonFormField<int>(
                      isExpanded: true,
                      initialValue: _radiusKm,
                      decoration: const InputDecoration(
                        labelText: 'Radius',
                        prefixIcon: Icon(Icons.radar_outlined),
                      ),
                      items: [
                        for (final km in Broadcast.radii) DropdownMenuItem(value: km, child: Text(Broadcast.radiusLabel(km))),
                      ],
                      onChanged: (v) => setState(() { _radiusKm = v!; }),
                    ),
                    TextFormField(
                      controller: _societyController,
                      decoration: const InputDecoration(labelText: 'Society or sector (optional)'),
                    ),
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: _flatSize,
                      decoration: const InputDecoration(labelText: 'Flat size'),
                      items: [for (final size in Broadcast.flatSizes) DropdownMenuItem(value: size, child: Text(size))],
                      validator: (v) => Validators.required(v, label: 'Flat size'),
                      onChanged: (v) => setState(() { _flatSize = v; }),
                    ),
                    DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: _txnType,
                      decoration: const InputDecoration(labelText: 'What do you need?'),
                      items: [
                        for (final e in Broadcast.wants.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
                      ],
                      onChanged: (v) => setState(() { _txnType = v!; }),
                    ),
                    Row(
                      children: [
                        Expanded(
                          child: WithAmountWords(controller: _budgetMinController, child: TextFormField(
                            controller: _budgetMinController,
                            keyboardType: TextInputType.number,
                            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                            decoration: const InputDecoration(
                              labelText: 'Budget min',
                              prefixIcon: Icon(Icons.currency_rupee),
                            ),
                            validator: (v) => Validators.required(v, label: 'Budget min'),
                          )),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(
                          child: WithAmountWords(controller: _budgetMaxController, child: TextFormField(
                            controller: _budgetMaxController,
                            keyboardType: TextInputType.number,
                            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                            decoration: const InputDecoration(labelText: 'Budget max'),
                            validator: (v) =>
                                Validators.required(v, label: 'Budget max') ??
                                ((int.tryParse(v!) ?? 0) < (int.tryParse(_budgetMinController.text) ?? 0) || int.tryParse(v) == 0 ? 'Must be more than the minimum' : null),
                          )),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xl),
                AppButton(
                  label: 'Send to channel partners',
                  expand: true,
                  loading: _submitting,
                  onPressed: _submit,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
