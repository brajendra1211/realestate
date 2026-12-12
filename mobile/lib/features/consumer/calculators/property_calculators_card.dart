import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/amount_words.dart';
import '../../../core/utils/area_units.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/area_converter.dart';
import '../../../core/widgets/donut_chart.dart';

/// The home screen's property calculators (the website's CalculatorTabs): EMI, stamp duty and land units under one
/// small tab bar. Every amount is also written in words, and each calculator has a ring chart.
class PropertyCalculatorsCard extends StatefulWidget {
  const PropertyCalculatorsCard({super.key});

  @override
  State<PropertyCalculatorsCard> createState() => _PropertyCalculatorsCardState();
}

class _PropertyCalculatorsCardState extends State<PropertyCalculatorsCard> {
  int _tab = 0;
  static const _tabs = [(Icons.calculate_outlined, 'EMI'), (Icons.account_balance_outlined, 'Stamp Duty'), (Icons.straighten, 'Land Unit')];

  @override
  Widget build(BuildContext context) {
    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Property Calculators', style: AppTextStyles.h3),
          const SizedBox(height: 2),
          Text('EMI, stamp duty and land units in one place', style: AppTextStyles.caption),
          const SizedBox(height: AppSpacing.s12),
          // The small tab bar.
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.pill)),
            child: Row(
              children: [
                for (var i = 0; i < _tabs.length; i++)
                  Expanded(
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => setState(() => _tab = i),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
                        decoration: BoxDecoration(
                          color: _tab == i ? AppColors.primary : Colors.transparent,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(_tabs[i].$1, size: 16, color: _tab == i ? AppColors.textOnPrimary : AppColors.textSecondary),
                            const SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                _tabs[i].$2,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: AppTextStyles.small.copyWith(
                                  fontWeight: FontWeight.w700,
                                  color: _tab == i ? AppColors.textOnPrimary : AppColors.textSecondary,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          IndexedStack(
            // Each calculator keeps what was typed while another tab is open.
            index: _tab,
            sizing: StackFit.loose,
            children: [
              Visibility(visible: _tab == 0, maintainState: true, child: const _EmiCalculator()),
              Visibility(visible: _tab == 1, maintainState: true, child: const _StampDutyCalculator()),
              Visibility(visible: _tab == 2, maintainState: true, child: const _LandCalculator()),
            ],
          ),
        ],
      ),
    );
  }
}

// ── Shared bits ───────────────────────────────────────────────────────────────

const _amber = Color(0xFFF59E0B);
const _green = Color(0xFF10B981);

/// The amount in words, small, under a figure.
class _Words extends StatelessWidget {
  const _Words(this.amount, {this.color, this.align = TextAlign.start});
  final num amount;
  final Color? color;
  final TextAlign align;

  @override
  Widget build(BuildContext context) {
    final w = amountInWords(amount);
    if (w.isEmpty) return const SizedBox.shrink();
    return Text(
      w,
      textAlign: align,
      style: AppTextStyles.small.copyWith(fontSize: 11, color: color ?? AppColors.textMuted),
    );
  }
}

/// The blue headline box: a label, a big figure and the figure in words.
class _Headline extends StatelessWidget {
  const _Headline({required this.label, required this.amount, this.sub});
  final String label;
  final num amount;
  final String? sub;

  @override
  Widget build(BuildContext context) {
    final onBlue = AppColors.textOnPrimary.withValues(alpha: 0.9);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(gradient: AppColors.gradientPrimary, borderRadius: BorderRadius.circular(AppRadius.md)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: AppTextStyles.caption.copyWith(color: onBlue)),
          const SizedBox(height: AppSpacing.xs),
          Text(amount > 0 ? inr(amount) : '₹—', style: AppTextStyles.h1.copyWith(color: AppColors.textOnPrimary)),
          _Words(amount, color: onBlue),
          if (sub != null) ...[const SizedBox(height: 2), Text(sub!, style: AppTextStyles.small.copyWith(color: onBlue))],
        ],
      ),
    );
  }
}

/// A result row: label on the left, amount and its words on the right.
class _Row extends StatelessWidget {
  const _Row(this.label, this.amount, {this.strong = false, this.color});
  final String label;
  final num amount;
  final bool strong;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: strong ? AppTextStyles.bodyBold : AppTextStyles.body),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  amount > 0 ? inr(amount) : '—',
                  style: AppTextStyles.bodyBold.copyWith(color: color ?? AppColors.textPrimary, fontSize: strong ? 16 : 14),
                ),
                _Words(amount, align: TextAlign.end),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// A ₹ amount box with a clear (×) button and the amount in words under it.
class _MoneyField extends StatefulWidget {
  const _MoneyField({required this.label, required this.initial, required this.onChanged, this.helper});
  final String label;
  final String initial;
  final String? helper;
  final ValueChanged<double> onChanged;

  @override
  State<_MoneyField> createState() => _MoneyFieldState();
}

class _MoneyFieldState extends State<_MoneyField> {
  late final _c = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _changed() {
    setState(() {});
    widget.onChanged(double.tryParse(_c.text) ?? 0);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: _c,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(12)],
          decoration: InputDecoration(
            labelText: widget.label,
            prefixText: '₹ ',
            helperText: widget.helper,
            helperMaxLines: 2,
            suffixIcon: _c.text.isEmpty
                ? null
                : IconButton(
                    tooltip: 'Clear',
                    icon: const Icon(Icons.close_rounded, size: 20),
                    onPressed: () {
                      _c.clear();
                      _changed();
                    },
                  ),
          ),
          onChanged: (_) => _changed(),
        ),
        Padding(
          padding: const EdgeInsets.only(top: 2, left: 4),
          child: _Words(double.tryParse(_c.text) ?? 0, color: AppColors.primaryDark),
        ),
      ],
    );
  }
}

// ── EMI ───────────────────────────────────────────────────────────────────────

class _EmiCalculator extends StatefulWidget {
  const _EmiCalculator();

  @override
  State<_EmiCalculator> createState() => _EmiCalculatorState();
}

class _EmiCalculatorState extends State<_EmiCalculator> {
  double _lakhs = 50;
  double _rate = 8.5;
  double _years = 20;

  Widget _head(String label, String value, [String? words]) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Expanded(
        child: Text(label, style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600)),
      ),
      Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Text(value, style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
          if (words != null) Text(words, style: AppTextStyles.small.copyWith(fontSize: 11, color: AppColors.textMuted)),
        ],
      ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final principal = _lakhs * 100000;
    final r = _rate / 12 / 100;
    final n = _years * 12;
    final emi = r > 0 && n > 0 ? principal * r * pow(1 + r, n) / (pow(1 + r, n) - 1) : (n > 0 ? principal / n : 0.0);
    final total = emi * n;
    final interest = max(0.0, total - principal);
    final interestPct = total > 0 ? (interest / total * 100).round() : 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _Headline(label: 'Monthly EMI', amount: emi),
        const SizedBox(height: AppSpacing.md),
        _head('Loan Amount', _lakhs >= 100 ? '₹${(_lakhs / 100).toStringAsFixed(2)} Cr' : '₹${_lakhs.toStringAsFixed(0)} Lac', amountInWords(principal)),
        Slider(value: _lakhs, min: 5, max: 300, divisions: 59, onChanged: (v) => setState(() => _lakhs = v)),
        _head('Interest Rate (p.a.)', '${_rate.toStringAsFixed(1)}%'),
        Slider(value: _rate, min: 6, max: 15, divisions: 90, onChanged: (v) => setState(() => _rate = v)),
        _head('Loan Tenure', '${_years.toStringAsFixed(0)} Years'),
        Slider(value: _years, min: 1, max: 30, divisions: 29, onChanged: (v) => setState(() => _years = v)),
        const SizedBox(height: AppSpacing.sm),
        Center(
          child: DonutChart(
            title: 'Interest',
            big: '$interestPct%',
            note: 'of total paid',
            segments: [DonutSegment('Principal', principal, AppColors.primary), DonutSegment('Interest', interest, _amber)],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        _Row('Principal amount', principal),
        _Row('Total interest', interest, color: AppColors.warningDark),
        const Divider(),
        _Row('Total payment', total, strong: true),
      ],
    );
  }
}

// ── Stamp duty ────────────────────────────────────────────────────────────────

class _StateRate {
  const _StateRate(this.name, this.male, this.female, this.joint, this.reg, {this.regCap, this.concessionUpTo, this.note, this.womenNoReg = false});
  final String name;
  final double male, female, joint, reg;
  final double? regCap;
  final double? concessionUpTo;
  final String? note;
  final bool womenNoReg;
}

/// Indicative residential rates (urban areas), the same table as the website's StampDutyCalculator.tsx.
const _states = [
  _StateRate('Uttar Pradesh', 7, 6, 6.5, 1, concessionUpTo: 10000000, note: 'Women get 1% off on property up to ₹1 crore.'),
  _StateRate('Delhi', 6, 4, 5, 1),
  _StateRate('Haryana', 7, 5, 6, 1, regCap: 50000, note: 'Urban rate; registration is a slab fee of up to ₹50,000.'),
  _StateRate('Punjab', 7, 5, 6, 1, regCap: 200000),
  _StateRate('Rajasthan', 6, 5, 5.5, 1),
  _StateRate('Maharashtra', 6, 5, 6, 1, regCap: 30000, note: 'Includes 1% metro cess in Mumbai, Pune and other metro areas; women get 1% off.'),
  _StateRate('Karnataka', 5, 5, 5, 1),
  _StateRate('Tamil Nadu', 7, 7, 7, 2),
  _StateRate('Telangana', 5.5, 5.5, 5.5, 0.5, note: 'Includes transfer duty.'),
  _StateRate('Gujarat', 4.9, 4.9, 4.9, 1, womenNoReg: true, note: 'Women are usually exempt from the registration fee.'),
  _StateRate('West Bengal', 6, 6, 6, 1, note: '7% above ₹1 crore in urban areas.'),
  _StateRate('Madhya Pradesh', 7.5, 7.5, 7.5, 3),
];

class _StampDutyCalculator extends StatefulWidget {
  const _StampDutyCalculator();

  @override
  State<_StampDutyCalculator> createState() => _StampDutyCalculatorState();
}

class _StampDutyCalculatorState extends State<_StampDutyCalculator> {
  double _value = 5000000;
  int _state = 0;
  String _buyer = 'MALE';
  // null = the state's usual rate; otherwise the user's own figure.
  double? _dutyEdit;
  double? _regEdit;

  ({double duty, double reg}) _defaults() {
    final s = _states[_state];
    final concession = s.concessionUpTo == null || _value <= s.concessionUpTo!;
    final duty = _buyer == 'MALE' || !concession ? s.male : (_buyer == 'FEMALE' ? s.female : s.joint);
    final reg = s.womenNoReg && _buyer == 'FEMALE' ? 0.0 : s.reg;
    return (duty: duty, reg: reg);
  }

  Widget _pct(String label, double value, ValueChanged<double?> onChanged) => TextFormField(
    // Rebuilt with the state's rate when the state or buyer changes.
    key: ValueKey('$label-$_state-$_buyer'),
    initialValue: areaPlain(value),
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(5)],
    decoration: InputDecoration(labelText: label, suffixText: '%'),
    onChanged: (x) => onChanged(double.tryParse(x) ?? 0),
  );

  @override
  Widget build(BuildContext context) {
    final s = _states[_state];
    final d = _defaults();
    final dutyPct = _dutyEdit ?? d.duty;
    final regPct = _regEdit ?? d.reg;
    final duty = _value * dutyPct / 100;
    final regRaw = _value * regPct / 100;
    final reg = _regEdit == null && s.regCap != null ? min(regRaw, s.regCap!) : regRaw;
    final taxes = duty + reg;
    final effective = _value > 0 ? taxes / _value * 100 : 0.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _Headline(label: 'Stamp duty + registration', amount: taxes, sub: '${effective.toStringAsFixed(2)}% of the property value'),
        const SizedBox(height: AppSpacing.md),
        _MoneyField(
          label: 'Property value',
          initial: '5000000',
          helper: 'Agreement value or circle rate, whichever is higher',
          onChanged: (v) => setState(() => _value = v),
        ),
        const SizedBox(height: AppSpacing.s12),
        DropdownButtonFormField<int>(
          initialValue: _state,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'State'),
          items: [for (var i = 0; i < _states.length; i++) DropdownMenuItem(value: i, child: Text(_states[i].name))],
          onChanged: (i) => setState(() {
            _state = i ?? 0;
            _dutyEdit = null;
            _regEdit = null;
          }),
        ),
        const SizedBox(height: AppSpacing.s12),
        Text('Buyer', style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600)),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.sm,
          children: [
            for (final (id, label) in const [('MALE', 'Male'), ('FEMALE', 'Female'), ('JOINT', 'Joint')])
              ChoiceChip(
                label: Text(label),
                selected: _buyer == id,
                onSelected: (_) => setState(() {
                  _buyer = id;
                  _dutyEdit = null;
                  _regEdit = null;
                }),
              ),
          ],
        ),
        const SizedBox(height: AppSpacing.s12),
        Row(
          children: [
            Expanded(child: _pct('Stamp duty', d.duty, (v) => setState(() => _dutyEdit = v))),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: _pct('Registration', d.reg, (v) => setState(() => _regEdit = v))),
          ],
        ),
        if (s.note != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.sm)),
            child: Text(s.note!, style: AppTextStyles.small.copyWith(color: AppColors.primaryDark)),
          ),
        ],
        const SizedBox(height: AppSpacing.md),
        Center(
          child: DonutChart(
            title: 'Taxes',
            big: '${effective.toStringAsFixed(1)}%',
            note: 'of property value',
            segments: [
              DonutSegment('Property price', _value, AppColors.primary),
              DonutSegment('Stamp duty', duty, _amber),
              DonutSegment('Registration', reg, _green),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        _Row('Property value', _value),
        _Row('Stamp duty (${areaPlain(dutyPct)}%)', duty, color: AppColors.warningDark),
        _Row('Registration (${areaPlain(regPct)}%${reg < regRaw ? ', max ${inr(s.regCap!)}' : ''})', reg, color: AppColors.warningDark),
        const Divider(),
        _Row('Total cost', _value + taxes, strong: true),
        const SizedBox(height: AppSpacing.xs),
        Text(
          'Indicative urban rates. Local cess, slabs and circle rates vary: confirm with the sub-registrar office before paying.',
          style: AppTextStyles.small.copyWith(color: AppColors.textMuted),
        ),
      ],
    );
  }
}

// ── Land units ────────────────────────────────────────────────────────────────

class _LandCalculator extends StatefulWidget {
  const _LandCalculator();

  @override
  State<_LandCalculator> createState() => _LandCalculatorState();
}

class _LandCalculatorState extends State<_LandCalculator> {
  String _qty = '500';
  String _unit = 'GAJ';
  double? _sqft = sqftOfArea('500', 'GAJ');
  double _rate = 25000;

  @override
  Widget build(BuildContext context) {
    final qty = double.tryParse(_qty) ?? 0;
    final total = _sqft != null && _rate > 0 ? qty * _rate : 0.0;
    final perSqft = total > 0 && _sqft != null ? total / _sqft! : 0.0;
    // A rough buying cost for the ring: Uttar Pradesh's usual 7% stamp duty + 1% registration.
    final estDuty = total * 0.07, estReg = total * 0.01;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _Headline(label: 'Total land value', amount: total),
        const SizedBox(height: AppSpacing.md),
        AreaConverter(
          label: 'Land area',
          initialValue: _qty,
          initialUnit: _unit,
          onChanged: (value, unit, sqft) => setState(() {
            _qty = value;
            _unit = unit;
            _sqft = sqft;
          }),
        ),
        const SizedBox(height: AppSpacing.s12),
        _MoneyField(label: 'Rate per ${areaUnitShort[_unit]} (optional)', initial: '25000', onChanged: (v) => setState(() => _rate = v)),
        if (total > 0) ...[
          const SizedBox(height: AppSpacing.md),
          Center(
            child: DonutChart(
              title: 'Buying cost',
              big: shortInr(total + estDuty + estReg),
              note: 'with stamp duty',
              segments: [
                DonutSegment('Land price', total, AppColors.primary),
                DonutSegment('Stamp duty (7%)', estDuty, _amber),
                DonutSegment('Registration (1%)', estReg, _green),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Center(
            child: Text(
              'Estimate at Uttar Pradesh rates; see the Stamp Duty tab for your state.',
              style: AppTextStyles.small.copyWith(color: AppColors.textMuted),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          _Row('Rate per sq ft', perSqft),
          _Row('Rate per gaj', perSqft * 9, color: AppColors.warningDark),
          const Divider(),
          _Row('Land price', total, strong: true),
        ],
      ],
    );
  }
}
