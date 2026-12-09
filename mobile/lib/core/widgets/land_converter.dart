import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/property_type_options.dart';

/// Land size calculator: bigha on the left, acre on the right. Typing in either box fills the other.
class LandConverter extends StatefulWidget {
  const LandConverter({super.key, this.initialBigha = '', this.initialAcre = '', required this.onChanged});

  final String initialBigha;
  final String initialAcre;

  /// Called with (bigha, acre) after either box changes.
  final void Function(String bigha, String acre) onChanged;

  @override
  State<LandConverter> createState() => _LandConverterState();
}

class _LandConverterState extends State<LandConverter> {
  late final _bigha = TextEditingController(text: widget.initialBigha.isNotEmpty ? widget.initialBigha : bighaOfAcre(widget.initialAcre));
  late final _acre = TextEditingController(text: widget.initialAcre.isNotEmpty ? widget.initialAcre : acreOfBigha(widget.initialBigha));

  @override
  void dispose() {
    _bigha.dispose();
    _acre.dispose();
    super.dispose();
  }

  static final _digits = [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(9)];

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: TextFormField(
            controller: _bigha,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: _digits,
            decoration: const InputDecoration(labelText: 'Bigha'),
            onChanged: (x) {
              _acre.text = acreOfBigha(x);
              widget.onChanged(x, _acre.text);
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(AppSpacing.sm, AppSpacing.md, AppSpacing.sm, 0),
          child: Text('=', style: AppTextStyles.h2),
        ),
        Expanded(
          child: TextFormField(
            controller: _acre,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            inputFormatters: _digits,
            decoration: const InputDecoration(labelText: 'Acre'),
            onChanged: (x) {
              _bigha.text = bighaOfAcre(x);
              widget.onChanged(_bigha.text, x);
            },
          ),
        ),
      ],
    );
  }
}
