import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

class NavDockItem {
  const NavDockItem({required this.icon, required this.label, IconData? activeIcon}) : activeIcon = activeIcon ?? icon;

  final IconData icon;

  /// Shown instead of [icon] when this tab is selected (usually the filled version).
  final IconData activeIcon;
  final String label;
}

/// Bottom tab bar: white surface, active icon + label in primary with a small
/// neon pill indicator above it, inactive items in muted text colour.
class NavDock extends StatelessWidget {
  const NavDock({
    super.key,
    required this.items,
    required this.currentIndex,
    required this.onTap,
  });

  final List<NavDockItem> items;
  final int currentIndex;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(top: BorderSide(color: AppColors.border)),
        boxShadow: [BoxShadow(color: AppColors.shadowBlue, blurRadius: 16, offset: Offset(0, -4))],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: List.generate(items.length, (i) {
              final item = items[i];
              final active = i == currentIndex;
              final color = active ? AppColors.primary : AppColors.textMuted;
              final labelColor = active ? AppColors.primaryDark : AppColors.textSecondary;
              return Expanded(
                child: InkWell(
                  onTap: () => onTap(i),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        curve: Curves.easeOutCubic,
                        width: active ? 20 : 0,
                        height: 3,
                        margin: const EdgeInsets.only(bottom: 5),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          borderRadius: BorderRadius.circular(3),
                          
                        ),
                      ),
                      Icon(active ? item.activeIcon : item.icon, size: 24, color: color),
                      const SizedBox(height: 2),
                      Text(
                        item.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.small.copyWith(color: labelColor, fontWeight: active ? FontWeight.w600 : FontWeight.w500),
                      ),
                    ],
                  ),
                ),
              );
            }),
          ),
        ),
      ),
    );
  }
}
