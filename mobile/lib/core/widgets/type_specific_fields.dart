import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/amount_words.dart';
import '../utils/area_units.dart';
import '../utils/property_type_options.dart';
import '../utils/property_type_spec.dart';
import 'area_converter.dart';
import 'area_rate.dart';
import 'gaj_converter.dart';

/// The BHK drop-down: 1 to 5, then "6+" (stored as 6).
const bhkOptions = [
  FieldOption('1', '1 BHK'),
  FieldOption('2', '2 BHK'),
  FieldOption('3', '3 BHK'),
  FieldOption('4', '4 BHK'),
  FieldOption('5', '5 BHK'),
  FieldOption('6', '6+ BHK'),
];

/// The type-specific part of every listing form: bedrooms and floor for a flat, gender / sharing / meals for a PG,
/// plot dimensions for a plot, clear height and loading docks for a warehouse (see property_type_spec.dart).
/// Put it in a form and call `values.toPayload()` on submit.
///
/// When the parent changes the property type it must call `values.setType(...)` and rebuild; the widget is keyed by
/// type so it starts clean.
class TypeSpecificFields extends StatefulWidget {
  TypeSpecificFields({required this.values, this.listingType = 'RENT', this.hiddenFields = const {}, this.onlyFields, this.onlyExtras, this.hiddenExtras = const {}, this.noDefaults = false, this.price}) : super(key: ValueKey('${values.type}|${onlyFields?.join(',')}|${onlyExtras?.join(',')}'));

  /// When set, only these standard fields are drawn (and not the "More about" box), so a parent can place a few of them
  /// elsewhere, for example the charges next to the price.
  final Set<String>? onlyFields;

  /// When set (together with onlyFields), these extras are drawn as plain fields too, outside the "More about" box.
  final Set<String>? onlyExtras;

  /// Extras the parent draws itself (for example the pin code, placed with the address).
  final Set<String> hiddenExtras;

  final TypeFieldsValues values;

  /// The price box of the form: with it, the rate per sq ft and per gaj is shown under the area.
  final TextEditingController? price;

  /// A customer's requirement: nothing is pre-picked, so only what they choose is sent.
  final bool noDefaults;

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

  /// A rupee box writes its amount in words underneath.
  String? _words(String label, String key) {
    final words = label.contains('₹') ? amountInWords(num.tryParse(v.get(key) ?? '') ?? 0) : '';
    return words.isEmpty ? null : words;
  }

  void _typed(String label, String key, String x) => label.contains('₹') ? setState(() => v.set(key, x)) : v.set(key, x);

  Widget _gap(Widget w) => Padding(padding: const EdgeInsets.only(bottom: AppSpacing.s12), child: w);

  Widget _withRate(Widget areaBox) {
    final price = widget.price;
    if (price == null) return areaBox;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        areaBox,
        AreaRate(
          price: price,
          perMonth: widget.listingType == 'RENT',
          sqft: () => num.tryParse(v.get('areaSqft') ?? '') ?? sqftOfArea(v.get('td_areaValue') ?? '', v.get('td_areaUnit') ?? 'SQFT') ?? 0,
        ),
      ],
    );
  }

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
      case 'bedrooms':
        options = bhkOptions;
    }
    if (options != null) {
      final opts = options;
      var current = v.get(field) ?? (widget.noDefaults ? null : fallback);
      if (field == 'bedrooms' && current != null && !opts.any((o) => o.value == current)) {
        final n = int.tryParse(current);
        current = n == null || n < 1 ? null : '${n > 6 ? 6 : n}'; // a saved 8 shows as 6+
      }
      return _gap(
        DropdownButtonFormField<String>(
          initialValue: current,
          isExpanded: true,
          decoration: _decoration(decorated),
          items: [
            if (field == 'facingDirection') const DropdownMenuItem<String>(value: null, child: Text('Not sure')),
            if (field == 'bedrooms') DropdownMenuItem<String>(value: null, child: Text(required ? 'Select…' : 'Not applicable')),
            for (final o in opts) DropdownMenuItem(value: o.value, child: Text(o.label, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: (x) => setState(() => v.set(field, x ?? '')),
        ),
      );
    }

    final numeric = numericStdFields.contains(field);
    if (field == 'areaSqft' && propertyTypeUsesAreaConverter(spec.type)) return _withRate(_converter(spec));
    if (field == 'areaSqft' && propertyTypeShowsGaj(spec.type)) {
      // A listing saved with gaj only starts from that.
      final sqft = v.get(field) ?? sqftOfGaj(v.get('td_areaGaj') ?? '');
      if (sqft.isNotEmpty) v.set(field, sqft);
      return _withRate(_gap(
        GajConverter(
          initialSqft: sqft,
          sqftLabel: required ? 'Sq ft *' : 'Sq ft',
          validator: required ? (x) => (x == null || x.trim().isEmpty) ? '$label is required' : null : null,
          onChanged: (x) => setState(() {
            v.set(field, x);
            v.set('td_areaGaj', gajOfSqft(x)); // the listing shows both units
          }),
        ),
      ));
    }
    final box = _gap(
      TextFormField(
        initialValue: v.get(field),
        keyboardType: numeric ? TextInputType.number : TextInputType.text,
        inputFormatters: numeric ? [FilteringTextInputFormatter.digitsOnly] : null,
        decoration: _decoration(decorated).copyWith(
          helperText: _words(label, field),
          helperMaxLines: 2,
          hintText: label == 'Number of floors' ? 'Floor number (e.g. 1/2/3/4/5)' : null,
          floatingLabelBehavior: label == 'Number of floors' ? FloatingLabelBehavior.always : null,
        ),
        // Where gaj is offered, either unit will do.
        validator: required
            ? (x) => (x == null || x.trim().isEmpty) && !(field == 'areaSqft' && v.get('td_areaGaj') != null) ? '$label is required' : null
            : null,
        onChanged: (x) => field == 'areaSqft' ? setState(() => v.set(field, x)) : _typed(label, field, x),
      ),
    );
    return field == 'areaSqft' ? _withRate(box) : box;
  }

  /// Plots, commercial plots, land and warehouses: the area in any unit. What was typed is kept (areaValue +
  /// areaUnit) and the columns the site searches on (sq ft, gaj, bigha, acre) are filled from it.
  Widget _converter(TypeSpec spec) {
    var unit = v.get('td_areaUnit');
    var qty = v.get('td_areaValue') ?? '';
    if (unit == null) {
      // A listing saved before the converter starts from what it has.
      if (spec.type == 'LAND') {
        final bigha = v.get('td_landBigha'), acre = v.get('td_landAcre');
        unit = bigha == null && acre != null ? 'ACRE' : 'BIGHA_UP';
        qty = bigha ?? acre ?? '';
      } else {
        unit = 'SQFT';
        qty = v.get('areaSqft') ?? sqftOfGaj(v.get('td_areaGaj') ?? '');
      }
    }
    final required = spec.required.contains('areaSqft');
    final label = spec.labels['areaSqft'] ?? (spec.type == 'LAND' ? 'Land area' : 'Total area');
    final hasExtra = spec.extras.map((e) => e.key).toSet();
    return _gap(
      AreaConverter(
        label: required ? '$label *' : label,
        initialValue: qty,
        initialUnit: unit,
        validator: required ? (x) => (x == null || x.trim().isEmpty) ? '$label is required' : null : null,
        onChanged: (value, u, sqft) => setState(() {
          v.set('td_areaValue', value);
          v.set('td_areaUnit', u);
          String put(double Function(double) f) => sqft == null ? '' : areaPlain(f(sqft));
          if (spec.fields.contains('areaSqft')) v.set('areaSqft', put((x) => x.roundToDouble()));
          if (hasExtra.contains('areaGaj')) v.set('td_areaGaj', put((x) => areaInUnit(x, 'GAJ')));
          if (hasExtra.contains('landBigha')) v.set('td_landBigha', put((x) => areaInUnit(x, 'BIGHA_UP')));
          if (hasExtra.contains('landAcre')) v.set('td_landAcre', put((x) => areaInUnit(x, 'ACRE')));
        }),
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
            initialValue: e.options.any((o) => o.value == v.get(key)) ? v.get(key) : null, // an old typed value is not an option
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
            keyboardType: numeric ? TextInputType.number : (e.long ? TextInputType.multiline : TextInputType.text),
            minLines: e.long ? 3 : 1,
            maxLines: e.long ? 5 : 1,
            inputFormatters: e.long ? [LengthLimitingTextInputFormatter(500)] : numeric ? [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))] : null,
            decoration: _decoration(e.label, hint: e.placeholder, suffix: e.unit).copyWith(helperText: _words(e.label, key), helperMaxLines: 2, floatingLabelBehavior: e.placeholder == null ? null : FloatingLabelBehavior.always, hintMaxLines: e.long ? 4 : 1),
            onChanged: (x) => _typed(e.label, key, x),
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final spec = v.spec;
    // Property status (ready / under construction / new launch) is a sale thing; lease tenure and transaction type are rental things.
    final shownExtras = spec.extras.where((e) => !widget.hiddenExtras.contains(e.key) && !(e.key == 'propertyStatus' && widget.listingType == 'RENT') && !((e.key == 'leaseTenure' || (e.key == 'transactionType' && spec.type != 'PLOT')) && widget.listingType == 'SALE')).toList();
    // Rent Out only: the home can also run as a PG or an Airbnb / short stay. Shown in its own box, not with the rest.
    const pgAirbnbKeys = {'usableAsPg', 'usableAsAirbnb'};
    final pgAirbnb = widget.listingType == 'RENT' ? shownExtras.where((e) => pgAirbnbKeys.contains(e.key)).toList() : const <ExtraField>[];
    final bools = shownExtras.where((e) => e.kind == ExtraKind.boolean && !pgAirbnbKeys.contains(e.key)).toList();
    // The converter fills these; they are not typed separately.
    const converterKeys = {'areaGaj', 'landBigha', 'landAcre', 'areaValue', 'areaUnit'};
    final conv = propertyTypeUsesAreaConverter(spec.type);
    final others = shownExtras.where((e) => e.kind != ExtraKind.boolean && !pgAirbnbKeys.contains(e.key) && !(e.key == 'areaGaj' && propertyTypeShowsGaj(spec.type)) && !(conv && converterKeys.contains(e.key))).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final f in spec.fields.where((f) => !widget.hiddenFields.contains(f) && (widget.onlyFields?.contains(f) ?? true)))
          KeyedSubtree(key: ValueKey('${spec.type}-${v.get('commercialSubtype')}-$f'), child: _std(spec, f)),
        if (widget.onlyExtras != null)
          for (final e in spec.extras.where((e) => widget.onlyExtras!.contains(e.key)))
            KeyedSubtree(key: ValueKey('${spec.type}-${v.get('commercialSubtype')}-x-${e.key}'), child: _gap(_extra(e))),
        if (pgAirbnb.isNotEmpty && widget.onlyFields == null && widget.onlyExtras == null) ...[
          Material(
            color: const Color(0xFFF3EFFF),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.lg),
              side: const BorderSide(color: Color(0xFFD9CCFF)),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Also usable as PG or Airbnb?', style: AppTextStyles.bodyBold),
                  const SizedBox(height: 2),
                  Text('Turn on what this property allows, so renters and other partners know it can be used that way too.', style: AppTextStyles.caption),
                  for (final e in pgAirbnb) KeyedSubtree(key: ValueKey('${spec.type}-${e.key}'), child: _extra(e)),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.s12),
        ],
        if (shownExtras.isNotEmpty && widget.onlyFields == null)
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
                  // Land has no sq ft column, so its converter sits here.
                  if (spec.type == 'LAND') KeyedSubtree(key: const ValueKey('LAND-area'), child: _withRate(_converter(spec))),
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
