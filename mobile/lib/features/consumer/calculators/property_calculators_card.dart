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
  static const _tabs = [(Icons.calculate_outlined, 'Loan'), (Icons.account_balance_outlined, 'Stamp'), (Icons.straighten, 'Land'), (Icons.square_foot, 'Carpet')];

  @override
  Widget build(BuildContext context) {
    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Property Calculators', style: AppTextStyles.h3),
          const SizedBox(height: 2),
          Text('Loan payment, stamp duty, land units and carpet area', style: AppTextStyles.caption),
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
              Visibility(visible: _tab == 3, maintainState: true, child: const _CarpetCalculator()),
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
  double _amount = 5000000;
  double _rate = 8.5;
  double _years = 20;
  bool _allYears = false;

  Widget _number(String label, String initial, String suffix, ValueChanged<double> onChanged) => TextFormField(
    initialValue: initial,
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(5)],
    decoration: InputDecoration(labelText: label, suffixText: suffix),
    onChanged: (x) => setState(() => onChanged(double.tryParse(x) ?? 0)),
  );

  @override
  Widget build(BuildContext context) {
    // The same limits as the website, so a stray extra digit cannot produce nonsense.
    final principal = _amount.clamp(0, 100000000).toDouble();
    final r = _rate.clamp(0, 30) / 12 / 100;
    final n = _years.clamp(0, 40) * 12;
    final emi = n <= 0 ? 0.0 : (r > 0 ? principal * r * pow(1 + r, n) / (pow(1 + r, n) - 1) : principal / n);
    final total = emi * n;
    final interest = total > 0 ? max(0.0, total - principal) : 0.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _MoneyField(label: 'Loan Amount', initial: '5000000', onChanged: (v) => setState(() => _amount = v)),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(child: _number('Interest Rate (p.a.)', '8.5', '%', (v) => _rate = v)),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: _number('Loan Tenure', '20', 'Years', (v) => _years = v)),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        Text('Loan Payment Summary', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.sm),
        _Headline(label: 'Monthly EMI Amount', amount: emi),
        const SizedBox(height: AppSpacing.sm),
        _Row('Total Payment', total, strong: true),
        const Divider(),
        _Row('Principal Amount', total > 0 ? principal : 0),
        _Row('Total Interest', interest, color: AppColors.warningDark),
        if (total > 0) ..._schedule(principal, interest, emi, r, n.round()),
      ],
    );
  }

  /// The website's two charts and year table: where each year's payments go.
  List<Widget> _schedule(double principal, double interest, double emi, double r, int months) {
    final years = <({double principal, double interest, double balance})>[];
    var balance = principal, paid = 0.0, charged = 0.0;
    for (var m = 1; m <= months; m++) {
      final i = balance * r;
      final p = min(emi - i, balance);
      balance = max(balance - p, 0);
      paid += p;
      charged += i;
      if (m % 12 == 0 || m == months) {
        years.add((principal: paid, interest: charged, balance: balance));
        paid = charged = 0;
      }
    }
    if (years.isEmpty) return const [];
    final top = years.map((y) => y.principal + y.interest).reduce(max);
    const light = Color(0xFF818CF8);
    Widget key(Color color, String label) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [Container(width: 10, height: 10, color: color), const SizedBox(width: 4), Text(label, style: AppTextStyles.small)],
    );
    Widget cells(List<String> texts, TextStyle style) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          for (var i = 0; i < texts.length; i++)
            Expanded(flex: i == 0 ? 2 : 3, child: Text(texts[i], textAlign: i == 0 ? TextAlign.start : TextAlign.end, style: style)),
        ],
      ),
    );
    return [
      const SizedBox(height: AppSpacing.md),
      Text('Loan Cost Split', style: AppTextStyles.bodyBold),
      const SizedBox(height: AppSpacing.sm),
      Center(
        child: DonutChart(
          title: 'Interest',
          big: '${(interest / (principal + interest) * 100).round()}%',
          note: 'of total paid',
          segments: [DonutSegment('Principal Amount', principal, AppColors.primary), DonutSegment('Total Interest', interest, light)],
        ),
      ),
      const SizedBox(height: AppSpacing.md),
      Text('Yearly Principal vs Interest', style: AppTextStyles.bodyBold),
      const SizedBox(height: AppSpacing.sm),
      SizedBox(
        height: 140,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            for (final y in years)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 0.5),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Container(height: 140 * y.interest / top, color: light),
                      Container(height: 140 * y.principal / top, color: AppColors.primary),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [Text('Yr 1', style: AppTextStyles.small), Text('Yr ${years.length}', style: AppTextStyles.small)],
      ),
      const SizedBox(height: AppSpacing.xs),
      Wrap(alignment: WrapAlignment.center, spacing: AppSpacing.md, children: [key(AppColors.primary, 'Principal Paid'), key(light, 'Interest Paid')]),
      const SizedBox(height: AppSpacing.md),
      Text('Yearly Amortization Schedule', style: AppTextStyles.bodyBold),
      cells(['Year', 'Principal', 'Interest', 'Balance'], AppTextStyles.small.copyWith(color: AppColors.textMuted, fontWeight: FontWeight.w700)),
      const Divider(height: 1),
      for (var i = 0; i < (_allYears ? years.length : min(5, years.length)); i++)
        cells(['${i + 1}', shortInr(years[i].principal), shortInr(years[i].interest), shortInr(years[i].balance)], AppTextStyles.small),
      if (years.length > 5)
        TextButton(
          onPressed: () => setState(() => _allYears = !_allYears),
          child: Text(_allYears ? 'Show fewer years' : 'Show all ${years.length} years'),
        ),
    ];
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

// ── Carpet area & loading (mirrors src/lib/carpetArea.ts) ─────────────────────

class _CarpetCalculator extends StatefulWidget {
  const _CarpetCalculator();

  @override
  State<_CarpetCalculator> createState() => _CarpetCalculatorState();
}

class _CarpetCalculatorState extends State<_CarpetCalculator> {
  int _mode = 0; // 0 compare carpet, 1 from loading %, 2 building construction cost
  double _area = 1200, _floors = 1, _buildRate = 1850;
  double _sba = 1500, _carpet = 1050, _loading = 35, _rate = 8000, _extras = 600000, _tax = 11;

  Widget _number(String label, String initial, ValueChanged<double> onChanged) => TextFormField(
    key: ValueKey(label),
    initialValue: initial,
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(9)],
    decoration: InputDecoration(labelText: label),
    onChanged: (x) => setState(() => onChanged(double.tryParse(x) ?? 0)),
  );

  Widget _card(String label, String value, Color color) => Expanded(
    child: Container(
      padding: const EdgeInsets.all(AppSpacing.s12),
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(AppRadius.md)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: AppTextStyles.small.copyWith(color: Colors.white)),
          Text(value, style: AppTextStyles.h2.copyWith(color: Colors.white)),
        ],
      ),
    ),
  );

  Widget _line(String label, String value, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(child: Text(label, style: strong ? AppTextStyles.bodyBold : AppTextStyles.body)),
        const SizedBox(width: AppSpacing.sm),
        Flexible(child: Text(value, textAlign: TextAlign.end, style: AppTextStyles.bodyBold)),
      ],
    ),
  );

  /// Mirrors calculateConstruction in src/lib/carpetArea.ts.
  List<Widget> _construction() {
    final area = _area * _floors.floor();
    final total = area * _buildRate;
    Widget share(String label, int percent, {bool strong = false}) => _line(label, inr((total * percent / 100).roundToDouble()), strong: strong);
    return [
      _number('Built-Up Area per floor (sq.ft)', areaPlain(_area), (v) => _area = v),
      const SizedBox(height: AppSpacing.sm),
      _number('Construction cost per sq.ft (₹)', areaPlain(_buildRate), (v) => _buildRate = v),
      const SizedBox(height: AppSpacing.sm),
      _number('Total Floors (1 = Ground)', areaPlain(_floors), (v) => _floors = v),
      const SizedBox(height: AppSpacing.md),
      _Headline(label: 'Total estimated construction cost', amount: total, sub: '${formatArea(area)} sq.ft @ ₹${areaPlain(_buildRate)}/sq.ft'),
      const SizedBox(height: AppSpacing.s12),
      share('Civil Work Structure (65%)', 65),
      share('Finishing Work (35%)', 35),
      const Divider(),
      Text('Material & Labour Split', style: AppTextStyles.bodyBold),
      share('Material Cost (~62%)', 62),
      share('Labour & Supervision (~33%)', 33),
      share('Architect, Approvals & Design (~5%)', 5, strong: true),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final modeSelect = DropdownButtonFormField<int>(
      initialValue: _mode,
      isExpanded: true,
      decoration: const InputDecoration(labelText: 'Input Mode'),
      items: const [
        DropdownMenuItem(value: 0, child: Text('Compare RERA Carpet vs Super Built-Up Area', overflow: TextOverflow.ellipsis)),
        DropdownMenuItem(value: 1, child: Text('Estimate Carpet from Super Built-Up & Loading %', overflow: TextOverflow.ellipsis)),
        DropdownMenuItem(value: 2, child: Text('Building Construction Cost', overflow: TextOverflow.ellipsis)),
      ],
      onChanged: (x) => setState(() => _mode = x ?? 0),
    );
    if (_mode == 2) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [modeSelect, const SizedBox(height: AppSpacing.sm), ..._construction()]);
    }
    final fromLoading = _mode == 1;
    final sba = _sba;
    final carpet = fromLoading ? sba / (1 + _loading / 100) : min(sba, _carpet);
    final common = sba - carpet;
    final loadingPct = carpet > 0 ? common / carpet * 100 : 0.0;
    final efficiency = sba > 0 ? carpet / sba * 100 : 0.0;
    final agreement = sba * _rate + _extras;
    final taxes = agreement * _tax / 100;
    final total = agreement + taxes;
    final trueRate = carpet > 0 ? total / carpet : 0.0;
    final verdict = loadingPct > 40 ? 'Very High Loading (>40%)' : loadingPct > 30 ? 'Moderate High-Rise' : loadingPct > 25 ? 'Standard Market' : 'Fair / Efficient';
    String area(double x) => '${formatArea(x.roundToDouble())} sq.ft';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        modeSelect,
        const SizedBox(height: AppSpacing.sm),
        _number('Super Built-Up Area (sq.ft)', areaPlain(_sba), (v) => _sba = v),
        const SizedBox(height: AppSpacing.sm),
        fromLoading
            ? _number('Builder Loading (%)', areaPlain(_loading), (v) => _loading = v)
            : _number('RERA Carpet Area (sq.ft)', areaPlain(_carpet), (v) => _carpet = v),
        const SizedBox(height: AppSpacing.sm),
        _number('Quoted Rate (₹ / sq.ft on SBA)', areaPlain(_rate), (v) => _rate = v),
        const SizedBox(height: AppSpacing.sm),
        _MoneyField(label: 'Parking / PLC / Club', initial: '600000', onChanged: (v) => setState(() => _extras = v)),
        const SizedBox(height: AppSpacing.sm),
        _number('GST + Stamp Duty (%)', areaPlain(_tax), (v) => _tax = v),
        const SizedBox(height: AppSpacing.md),
        Row(
          children: [
            _card('Builder Loading', '${loadingPct.toStringAsFixed(1)}%', AppColors.primary),
            const SizedBox(width: AppSpacing.sm),
            _card('Carpet Efficiency', '${efficiency.toStringAsFixed(1)}%', _green),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        _Headline(label: 'True cost per carpet sq.ft', amount: trueRate, sub: 'Total all-in cost: ${inr(total)} · $verdict'),
        const SizedBox(height: AppSpacing.s12),
        ClipRRect(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          child: SizedBox(
            height: 14,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(flex: max(1, (efficiency * 10).round()), child: const ColoredBox(color: AppColors.primary)),
                Expanded(flex: max(0, ((100 - efficiency) * 10).round()), child: const ColoredBox(color: _amber)),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text('Usable carpet ${area(carpet)} · Loading area ${area(common)}', style: AppTextStyles.small),
        const SizedBox(height: AppSpacing.md),
        Text('Area & Cost Breakdown', style: AppTextStyles.bodyBold),
        _line('Super Built-Up Area (Billed)', area(sba)),
        _line('RERA Carpet Area (Usable)', area(carpet)),
        _line('Common Area Share', '${area(common)} (${loadingPct.toStringAsFixed(1)}%)'),
        _line('Cost of Common Space', inr(common * _rate)),
        _line('Agreement Value (Base + Extras)', inr(agreement)),
        _line('Taxes (GST + Stamp Duty)', inr(taxes)),
        const Divider(),
        _line('Base Rate / Carpet sq.ft', inr((carpet > 0 ? agreement / carpet : 0).roundToDouble()), strong: true),
        _line('True All-In Rate / Carpet sq.ft', inr(trueRate.roundToDouble()), strong: true),
      ],
    );
  }
}
