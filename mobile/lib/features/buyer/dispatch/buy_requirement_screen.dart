import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/area_units.dart';
import '../../../core/utils/budget_options.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/property_type_options.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/area_converter.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../services/buyer_dispatch_service.dart';

/// "Post my Buy requirement": the customer tells us everything they want. No payment and no buzzer: it goes to the
/// company's Buy desk (admin panel), and the team calls the customer within 24 to 48 hours.
class BuyRequirementScreen extends StatefulWidget {
  const BuyRequirementScreen({super.key, this.initialPropertyType, this.initialMin, this.initialMax});
  final String? initialPropertyType;
  final int? initialMin;
  final int? initialMax;

  @override
  State<BuyRequirementScreen> createState() => _BuyRequirementScreenState();
}

class _BuyRequirementScreenState extends State<BuyRequirementScreen> {
  late final BuyerDispatchService _service = BuyerDispatchService(ApiClient.instance.dio);
  final _name = TextEditingController();
  final _city = TextEditingController();
  final _locality = TextEditingController();
  final _society = TextEditingController();
  final _size = TextEditingController();
  final _notes = TextEditingController();
  late String? _propertyType = widget.initialPropertyType;
  late int? _min = widget.initialMin;
  late int? _max = widget.initialMax;
  int? _bhk;
  String? _buyingFor;
  String? _timeline;
  String? _loan;
  String? _furnishing;
  String? _parking;
  String? _contactTime;
  bool _busy = false;
  bool _done = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _city, _locality, _society, _size, _notes]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = 'Please enter your name.');
      return;
    }
    if (_city.text.trim().isEmpty) {
      setState(() => _error = 'Please tell us the city you want to buy in.');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      await _service.submitBuyRequirement({
        'name': _name.text.trim(),
        'city': _city.text.trim(),
        'locality': _locality.text.trim(),
        'society': _society.text.trim(),
        'propertyType': _propertyType,
        'bhk': propertyTypeHasBhk(_propertyType) ? _bhk : null,
        'budgetMin': _min,
        'budgetMax': _max,
        'budgetLabel': budgetLabelFor(_min, _max, rent: false),
        'size': _size.text.trim(),
        'buyingFor': _buyingFor,
        'timeline': _timeline,
        'loan': _loan,
        'furnishing': propertyTypeHasBhk(_propertyType) ? _furnishing : null,
        'parking': _parking,
        'contactTime': _contactTime,
        'notes': _notes.text.trim(),
      });
      if (mounted) setState(() { _done = true; _busy = false; });
    } on ApiException catch (e) {
      if (mounted) setState(() { _busy = false; _error = e.code.contains(' ') ? e.code : errorMessageFor(e); });
    }
  }

  Widget _gap() => const SizedBox(height: AppSpacing.md);

  Widget _choice(String label, List<(String, String)> options, String? value, void Function(String?) set) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.xs,
          children: [
            for (final o in options)
              ChoiceChip(
                label: Text(o.$2),
                selected: value == o.$1,
                onSelected: (on) => setState(() => set(on ? o.$1 : null)),
              ),
          ],
        ),
      ],
    );
  }

  Widget _budgetField(String label, int? value, void Function(int?) set, bool Function(int) allowed) {
    final options = budgetSteps(rent: false).where(allowed).toList();
    return DropdownButtonFormField<int?>(
      key: ValueKey('$label-$value-${options.length}'),
      initialValue: options.contains(value) ? value : null,
      isExpanded: true,
      decoration: InputDecoration(labelText: '$label budget'),
      items: [
        DropdownMenuItem<int?>(value: null, child: Text(label == 'Min' ? 'No min' : 'No max')),
        for (final o in options) DropdownMenuItem<int?>(value: o, child: Text(formatBudget(o, rent: false))),
      ],
      onChanged: (v) => setState(() { set(v); }),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: const Text('Post your Buy requirement'),
        actions: [TextButton(onPressed: () => context.push(RoutePaths.buyerMyRequirements), child: const Text('My requirements'))],
      ),
      body: SafeArea(child: _done ? _success(context) : _form(context)),
    );
  }

  Widget _success(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.screenH),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 64, color: AppColors.success),
            const SizedBox(height: AppSpacing.lg),
            Text('Requirement registered', style: Theme.of(context).textTheme.headlineMedium, textAlign: TextAlign.center),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'Our team will contact you within 24 to 48 hours with the best verified options.',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.xl),
            AppButton(label: 'Done', onPressed: () => Navigator.of(context).pop()),
            TextButton(onPressed: () => context.push(RoutePaths.buyerMyRequirements), child: const Text('See my requirements')),
          ],
        ),
      ),
    );
  }

  Widget _form(BuildContext context) {
    final hasBhk = propertyTypeHasBhk(_propertyType);
    return ListView(
      padding: const EdgeInsets.all(AppSpacing.screenH),
      children: [
        Text('Tell us what you want to buy. The more you share, the better the options we find. No payment needed.', style: Theme.of(context).textTheme.bodyMedium),
        _gap(),
        TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Your name *', prefixIcon: Icon(Icons.person_outline))),
        _gap(),
        Text('Where', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        TextField(controller: _city, decoration: const InputDecoration(labelText: 'City *')),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _locality, decoration: const InputDecoration(labelText: 'Area / sector / locality')),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _society, decoration: const InputDecoration(labelText: 'Society / project (if you have one in mind)')),
        _gap(),
        Text('What', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        DropdownButtonFormField<String?>(
          initialValue: _propertyType,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Property type'),
          items: [
            const DropdownMenuItem(value: null, child: Text('Any type')),
            for (final t in kPropertyTypeOptions) DropdownMenuItem(value: t.$2, child: Text(t.$1)),
          ],
          // A size typed for another type does not carry over into the converter's units.
          onChanged: (v) => setState(() { _propertyType = v; _size.clear(); }),
        ),
        if (hasBhk) ...[
          const SizedBox(height: AppSpacing.sm),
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
        const SizedBox(height: AppSpacing.sm),
        if (propertyTypeUsesAreaConverter(_propertyType))
          // Plots and land: any Indian unit; the lead carries it with its sq ft so every agent can read it.
          AreaConverter(
            key: ValueKey('buy-area-$_propertyType'),
            label: 'Size wanted',
            initialUnit: _propertyType == 'LAND' ? 'BIGHA_UP' : 'SQFT',
            onChanged: (value, unit, sqft) {
              final label = areaUnitOptions.firstWhere((o) => o.value == unit).label;
              _size.text = sqft == null ? '' : unit == 'SQFT' ? '${formatArea(sqft)} sq ft' : '$value $label = ${formatArea(sqft.roundToDouble())} sq ft';
            },
          )
        else
          TextField(controller: _size, decoration: const InputDecoration(labelText: 'Size wanted (e.g. 1200 sq ft or 200 gaj)')),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(child: _budgetField('Min', _min, (v) => _min = v, (o) => _max == null || o < _max!)),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: _budgetField('Max', _max, (v) => _max = v, (o) => _min == null || o > _min!)),
          ],
        ),
        _gap(),
        _choice('Buying for', const [('SELF_USE', 'Self use'), ('INVESTMENT', 'Investment')], _buyingFor, (v) => _buyingFor = v),
        _gap(),
        _choice(
          'When do you want to buy',
          const [('IMMEDIATE', 'Immediately'), ('1_MONTH', 'Within 1 month'), ('3_MONTHS', '1 to 3 months'), ('6_MONTHS', '3 to 6 months'), ('EXPLORING', 'Just exploring')],
          _timeline,
          (v) => _timeline = v,
        ),
        _gap(),
        _choice('Will you take a home loan', const [('YES', 'Yes'), ('NO', 'No')], _loan, (v) => _loan = v),
        if (hasBhk) ...[
          _gap(),
          _choice(
            'Furnishing',
            const [('ANY', 'Any'), ('FURNISHED', 'Furnished'), ('SEMI_FURNISHED', 'Semi-furnished'), ('UNFURNISHED', 'Unfurnished')],
            _furnishing,
            (v) => _furnishing = v,
          ),
        ],
        _gap(),
        _choice('Parking', const [('YES', 'Needed'), ('NO', 'Not needed')], _parking, (v) => _parking = v),
        _gap(),
        _choice(
          'Best time to call you',
          const [('MORNING', 'Morning'), ('AFTERNOON', 'Afternoon'), ('EVENING', 'Evening'), ('ANYTIME', 'Anytime')],
          _contactTime,
          (v) => _contactTime = v,
        ),
        _gap(),
        TextField(
          controller: _notes,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Anything else you need (floor, facing, near a school...)', alignLabelWithHint: true),
        ),
        if (_error != null) ...[
          _gap(),
          Text(_error!, style: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w600)),
        ],
        const SizedBox(height: AppSpacing.lg),
        AppButton(label: 'Submit Buy requirement', loading: _busy, expand: true, onPressed: _busy ? null : _submit),
        const SizedBox(height: AppSpacing.sm),
        Text('Our team will contact you within 24 to 48 hours.', textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}
