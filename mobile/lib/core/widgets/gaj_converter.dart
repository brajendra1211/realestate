import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/property_type_options.dart';

/// Area calculator: square feet on the left, gaj on the right. Typing in either box fills the other.
/// The value that is saved is always the square feet.
class GajConverter extends StatefulWidget {
  const GajConverter({super.key, this.controller, this.initialSqft, this.sqftLabel = 'Sq ft', this.gajLabel = 'Gaj', this.onChanged, this.validator});

  /// The square feet box. Without one, [initialSqft] fills a box of its own.
  final TextEditingController? controller;
  final String? initialSqft;
  final String sqftLabel;
  final String gajLabel;

  /// Called with the square feet after either box changes.
  final ValueChanged<String>? onChanged;
  final FormFieldValidator<String>? validator;

  @override
  State<GajConverter> createState() => _GajConverterState();
}

class _GajConverterState extends State<GajConverter> {
  late final TextEditingController _sqft = widget.controller ?? TextEditingController(text: widget.initialSqft ?? '');
  late final _gaj = TextEditingController(text: gajOfSqft(_sqft.text));

  @override
  void dispose() {
    if (widget.controller == null) _sqft.dispose();
    _gaj.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: TextFormField(
            controller: _sqft,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(8)],
            decoration: InputDecoration(labelText: widget.sqftLabel),
            validator: widget.validator,
            onChanged: (feet) {
              _gaj.text = gajOfSqft(feet);
              widget.onChanged?.call(feet);
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(AppSpacing.sm, AppSpacing.md, AppSpacing.sm, 0),
          child: Text('=', style: AppTextStyles.h2),
        ),
        Expanded(
          child: TextFormField(
            controller: _gaj,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(9)],
            decoration: InputDecoration(labelText: widget.gajLabel),
            onChanged: (gaj) {
              _sqft.text = sqftOfGaj(gaj);
              widget.onChanged?.call(_sqft.text);
            },
          ),
        ),
      ],
    );
  }
}
