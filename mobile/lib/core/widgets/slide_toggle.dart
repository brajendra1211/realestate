import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// Pick one of a few: the night plate slides to the chosen side.
class SlideToggle extends StatelessWidget {
  const SlideToggle({super.key, required this.labels, required this.index, required this.onChanged, this.icons});

  final List<String> labels;
  final List<IconData>? icons;
  final int index;

  /// Null while it cannot be changed.
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md + 4)),
      child: Stack(
        children: [
          Positioned.fill(
            child: AnimatedAlign(
              duration: const Duration(milliseconds: 280),
              curve: Curves.easeOutCubic,
              alignment: Alignment(-1 + index * 2 / (labels.length - 1), 0),
              child: FractionallySizedBox(
                widthFactor: 1 / labels.length,
                heightFactor: 1,
                child: DecoratedBox(decoration: BoxDecoration(color: AppColors.night, borderRadius: BorderRadius.circular(AppRadius.md))),
              ),
            ),
          ),
          Row(children: [for (var i = 0; i < labels.length; i++) Expanded(child: _side(i))]),
        ],
      ),
    );
  }

  Widget _side(int i) {
    final on = i == index;
    return Semantics(
      button: true,
      selected: on,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onChanged == null ? null : () => onChanged!(i),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 6),
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Row(
              children: [
                if (icons != null) ...[
                  Icon(icons![i], size: 18, color: on ? AppColors.primaryNeon : AppColors.textSecondary),
                  const SizedBox(width: 6),
                ],
                AnimatedDefaultTextStyle(
                  duration: const Duration(milliseconds: 200),
                  style: AppTextStyles.caption.copyWith(color: on ? AppColors.onNight : AppColors.textSecondary, fontWeight: FontWeight.w700),
                  child: Text(labels[i], maxLines: 1),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
