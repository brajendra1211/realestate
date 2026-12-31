import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/area_units.dart';

/// The area of a plot, commercial plot, land or warehouse, typed in any Indian unit (Sq ft, Gaj, Acre, Bigha UP or
/// WB, Guntha, Cent, Kanal, Marla …). Below it the same area is shown in every other unit.
class AreaConverter extends StatefulWidget {
  const AreaConverter({super.key, this.label = 'Total area', this.initialValue = '', this.initialUnit = 'SQFT', this.validator, this.pricePerSqft = 0, required this.onChanged});

  final String label;
  final String initialValue;
  final String initialUnit;
  final FormFieldValidator<String>? validator;

  /// Above 0, every unit in the results also shows its price.
  final double pricePerSqft;

  /// Called with the typed quantity, its unit, and the area in square feet (null when empty).
  final void Function(String value, String unit, double? sqft) onChanged;

  @override
  State<AreaConverter> createState() => _AreaConverterState();
}

class _AreaConverterState extends State<AreaConverter> {
  late final _qty = TextEditingController(text: widget.initialValue);
  late String _unit = areaUnitSqft.containsKey(widget.initialUnit) ? widget.initialUnit : 'SQFT';

  /// The results box folded to one line, to save room in a long form.
  bool _minimised = false;

  @override
  void dispose() {
    _qty.dispose();
    super.dispose();
  }

  void _changed() {
    setState(() {});
    widget.onChanged(_qty.text, _unit, sqftOfArea(_qty.text, _unit));
  }

  /// "₹2,778 per sq ft". Under ₹100 the paise are kept: a cheap rate must not read ₹0.
  String _price(String unit) {
    final p = widget.pricePerSqft * areaUnitSqft[unit]!;
    return '₹${formatArea(p < 100 ? (p * 100).roundToDouble() / 100 : p.roundToDouble())} per ${areaUnitShort[unit]}';
  }

  /// Minimise / expand the results box.
  Widget _toggle() => IconButton(
    tooltip: _minimised ? 'Show all units' : 'Minimise',
    visualDensity: VisualDensity.compact,
    padding: EdgeInsets.zero,
    constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
    // expand_more turned over for "up": the released icon font has no expand_less.
    icon: RotatedBox(
      quarterTurns: _minimised ? 0 : 2,
      child: const Icon(Icons.expand_more, color: AppColors.textOnPrimary),
    ),
    onPressed: () => setState(() => _minimised = !_minimised),
  );

  @override
  Widget build(BuildContext context) {
    final sqft = sqftOfArea(_qty.text, _unit);
    final others = areaUnitOptions.where((o) => o.value != 'SQFT' && o.value != 'GAJ' && o.value != _unit).toList();
    final priced = widget.pricePerSqft > 0;
    const onBlue = TextStyle(color: AppColors.textOnPrimary);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              flex: 2,
              child: TextFormField(
                controller: _qty,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(10)],
                decoration: InputDecoration(
                  labelText: widget.label,
                  hintText: 'e.g. 1000',
                  // Clears the area (and the results below) in one tap.
                  suffixIcon: _qty.text.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Clear',
                          icon: const Icon(Icons.close_rounded, size: 20),
                          onPressed: () {
                            _qty.clear();
                            _changed();
                          },
                        ),
                ),
                validator: widget.validator,
                onChanged: (_) => _changed(),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              flex: 3,
              child: DropdownButtonFormField<String>(
                initialValue: _unit,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Unit'),
                items: [
                  for (final o in areaUnitOptions)
                    DropdownMenuItem(
                      value: o.value,
                      child: Text(o.label, overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (x) {
                  _unit = x ?? 'SQFT';
                  _changed();
                },
              ),
            ),
          ],
        ),
        if (sqft != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Container(
            width: double.infinity,
            padding: _minimised ? const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.xs, AppSpacing.sm, AppSpacing.xs) : const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(color: AppColors.primary, borderRadius: BorderRadius.circular(AppRadius.lg)),
            child: _minimised
                ? Row(
                    children: [
                      Expanded(
                        child: Text(
                          '= ${formatArea(areaInUnit(sqft, 'SQFT'))} sq ft · ${formatArea(areaInUnit(sqft, 'GAJ'))} gaj',
                          style: AppTextStyles.bodyBold.merge(onBlue),
                        ),
                      ),
                      _toggle(),
                    ],
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Square Feet (Sq. Ft.)', style: AppTextStyles.caption.copyWith(color: AppColors.primaryLight)),
                                Text(formatArea(areaInUnit(sqft, 'SQFT')), style: AppTextStyles.h2.merge(onBlue)),
                                if (priced) Text(_price('SQFT'), style: AppTextStyles.caption.merge(onBlue)),
                              ],
                            ),
                          ),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Gaj (Square Yards)', style: AppTextStyles.caption.copyWith(color: AppColors.primaryLight)),
                                Text(formatArea(areaInUnit(sqft, 'GAJ')), style: AppTextStyles.h2.copyWith(color: const Color(0xFF6EE7B7))),
                                if (priced) Text(_price('GAJ'), style: AppTextStyles.caption.merge(onBlue)),
                              ],
                            ),
                          ),
                          _toggle(),
                        ],
                      ),
                      const Divider(color: Colors.white38, height: AppSpacing.lg),
                      Wrap(
                        spacing: AppSpacing.md,
                        runSpacing: AppSpacing.xs,
                        children: [
                          for (final o in others)
                            if (priced)
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Expanded(child: _area(sqft, o.value)),
                                  const SizedBox(width: AppSpacing.sm),
                                  Expanded(
                                    child: Text(_price(o.value), textAlign: TextAlign.end, style: AppTextStyles.bodyBold.merge(onBlue)),
                                  ),
                                ],
                              )
                            else
                              _area(sqft, o.value),
                        ],
                      ),
                    ],
                  ),
          ),
        ],
      ],
    );
  }

  /// "0.1033 acre", the figure in bold.
  Widget _area(double sqft, String unit) => Text.rich(
    TextSpan(
      children: [
        TextSpan(
          text: formatArea(areaInUnit(sqft, unit)),
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        TextSpan(
          text: ' ${areaUnitShort[unit]}',
          style: const TextStyle(color: AppColors.primaryLight),
        ),
      ],
    ),
    style: AppTextStyles.body.copyWith(color: AppColors.textOnPrimary),
  );
}
