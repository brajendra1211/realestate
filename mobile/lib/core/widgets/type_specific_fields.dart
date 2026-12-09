import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/property_type_options.dart';
import '../utils/property_type_spec.dart';
import 'gaj_converter.dart';

/// The type-specific part of every listing form: bedrooms and floor for a flat, gender / sharing / meals for a PG,
/// plot dimensions for a plot, clear height and loading docks for a warehouse (see property_type_spec.dart).
/// Put it in a form and call `values.toPayload()` on submit.
///
/// When the parent changes the property type it must call `values.setType(...)` and rebuild; the widget is keyed by
/// type so it starts clean.
class TypeSpecificFields extends StatefulWidget {
  TypeSpecificFields({required this.values, this.listingType = 'RENT', this.hiddenFields = const {}}) : super(key: ValueKey(values.type));

  final TypeFieldsValues values;

  /// For a sale the deposit becomes a booking token and "bachelors allowed" is not asked.
  final String listingType;

  /// Standard fields the parent form shows itself (for example the booking token, placed under the price).
  final Set<String> hiddenFields;

  @override
  State<TypeSpecificFields> createState() => _TypeSpecificFieldsState();
}

class _TypeSpecificFieldsState extends State<TypeSpecificFields> {
  TypeFieldsValues get v => widget.values;

  InputDecoration _decoration(String label, {String? hint, String? suffix}) =>
      InputDecoration(labelText: label, hintText: hint, suffixText: suffix);

  Widget _gap(Widget w) => Padding(padding: const EdgeInsets.only(bottom: AppSpacing.s12), child: w);

  Widget _std(TypeSpec spec, String field) {
    if (field == 'bachelorFriendly' && widget.listingType == 'SALE') return const SizedBox.shrink();
    var label = fieldLabel(spec, field);
    if (field == 'securityDeposit' && widget.listingType == 'SALE') label = 'Booking token (₹)';
    final required = spec.required.contains(field);
    final decorated = required ? '$label *' : label;

    if (field == 'foodIncluded' || field == 'bachelorFriendly') {
      final on = field == 'foodIncluded' ? v.get(field) == 'on' : v.get(field) != 'off';
      return _gap(
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          dense: true,
          title: Text(field == 'foodIncluded' ? '3-time meals included' : label),
          value: on,
          onChanged: (x) => setState(() {
            v.set(field, field == 'foodIncluded' ? (x ? 'on' : '') : (x ? '' : 'off'));
          }),
        ),
      );
    }

    List<FieldOption>? options;
    String? fallback;
    switch (field) {
      case 'furnishing':
        options = spec.furnishingOptions;
        fallback = options[options.length > 1 ? 1 : 0].value;
      case 'facingDirection':
        options = facingOptions;
      case 'pgGender':
        options = pgGenderOptions;
        fallback = 'UNISEX';
      case 'pgSharing':
        options = pgSharingOptions;
        fallback = 'DOUBLE';
      case 'commercialSubtype':
        options = commercialSubtypeOptions;
        fallback = 'OFFICE';
    }
    if (options != null) {
      final opts = options;
      final current = v.get(field) ?? fallback;
      return _gap(
        DropdownButtonFormField<String>(
          initialValue: current,
          isExpanded: true,
          decoration: _decoration(decorated),
          items: [
            if (field == 'facingDirection') const DropdownMenuItem<String>(value: null, child: Text('Not sure')),
            for (final o in opts) DropdownMenuItem(value: o.value, child: Text(o.label, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: (x) => setState(() => v.set(field, x ?? '')),
        ),
      );
    }

    final numeric = numericStdFields.contains(field);
    if (field == 'areaSqft' && propertyTypeShowsGaj(spec.type)) {
      // A listing saved with gaj only starts from that.
      final sqft = v.get(field) ?? sqftOfGaj(v.get('td_areaGaj') ?? '');
      if (sqft.isNotEmpty) v.set(field, sqft);
      return _gap(
        GajConverter(
          initialSqft: sqft,
          sqftLabel: required ? 'Sq ft *' : 'Sq ft',
          validator: required ? (x) => (x == null || x.trim().isEmpty) ? '$label is required' : null : null,
          onChanged: (x) {
            v.set(field, x);
            v.set('td_areaGaj', gajOfSqft(x)); // the listing shows both units
          },
        ),
      );
    }
    return _gap(
      TextFormField(
        initialValue: v.get(field),
        keyboardType: numeric ? TextInputType.number : TextInputType.text,
        inputFormatters: numeric ? [FilteringTextInputFormatter.digitsOnly] : null,
        decoration: _decoration(decorated),
        // Where gaj is offered, either unit will do.
        validator: required
            ? (x) => (x == null || x.trim().isEmpty) && !(field == 'areaSqft' && v.get('td_areaGaj') != null) ? '$label is required' : null
            : null,
        onChanged: (x) => v.set(field, x),
      ),
    );
  }

  Widget _extra(ExtraField e) {
    final key = 'td_${e.key}';
    switch (e.kind) {
      case ExtraKind.boolean:
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          dense: true,
          title: Text(e.label),
          value: v.get(key) == 'on',
          onChanged: (x) => setState(() => v.set(key, x ? 'on' : '')),
        );
      case ExtraKind.select:
        return _gap(
          DropdownButtonFormField<String>(
            initialValue: v.get(key),
            isExpanded: true,
            decoration: _decoration(e.label),
            items: [
              const DropdownMenuItem<String>(value: null, child: Text('Select…')),
              for (final o in e.options) DropdownMenuItem(value: o.value, child: Text(o.label, overflow: TextOverflow.ellipsis)),
            ],
            onChanged: (x) => setState(() => v.set(key, x ?? '')),
          ),
        );
      case ExtraKind.number:
      case ExtraKind.text:
        final numeric = e.kind == ExtraKind.number;
        return _gap(
          TextFormField(
            initialValue: v.get(key),
            keyboardType: numeric ? TextInputType.number : TextInputType.text,
            inputFormatters: numeric ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))] : null,
            decoration: _decoration(e.label, hint: e.placeholder, suffix: e.unit),
            onChanged: (x) => v.set(key, x),
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final spec = v.spec;
    final bools = spec.extras.where((e) => e.kind == ExtraKind.boolean).toList();
    final others = spec.extras.where((e) => e.kind != ExtraKind.boolean && !(e.key == 'areaGaj' && propertyTypeShowsGaj(spec.type))).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final f in spec.fields.where((f) => !widget.hiddenFields.contains(f))) KeyedSubtree(key: ValueKey('${spec.type}-${v.get('commercialSubtype')}-$f'), child: _std(spec, f)),
        if (spec.extras.isNotEmpty)
          Material(
            // A Material (not a decorated Container) so the switches inside show their ink.
            color: AppColors.primaryLight,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.lg),
              side: const BorderSide(color: AppColors.border),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('More about this ${spec.label.toLowerCase()}', style: AppTextStyles.bodyBold),
                  const SizedBox(height: AppSpacing.s12),
                  for (final e in others) KeyedSubtree(key: ValueKey('${spec.type}-${v.get('commercialSubtype')}-${e.key}'), child: _extra(e)),
                  for (final e in bools) KeyedSubtree(key: ValueKey('${spec.type}-${v.get('commercialSubtype')}-${e.key}'), child: _extra(e)),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
