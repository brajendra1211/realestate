import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../router/tab_roots.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'app_card.dart';

/// One place to go: icon, name and route.
typedef MenuItem = (IconData icon, String label, String path);

/// A titled card of icon buttons, four in a row, like the menu of a payment app.
class MenuSection extends StatelessWidget {
  const MenuSection({super.key, required this.title, required this.items});

  final String title;
  final List<MenuItem> items;

  @override
  Widget build(BuildContext context) {
    // Three in a row leave room for the names when the system text is large.
    final columns = MediaQuery.textScalerOf(context).scale(1) > 1.25 ? 3 : 4;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.s12),
      child: AppCard(
        padding: const EdgeInsets.fromLTRB(AppSpacing.sm, AppSpacing.md, AppSpacing.sm, AppSpacing.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.only(left: AppSpacing.sm, bottom: AppSpacing.sm),
              child: Text(title, style: AppTextStyles.h3),
            ),
            for (var i = 0; i < items.length; i += columns)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var j = i; j < i + columns; j++) Expanded(child: j < items.length ? _button(context, items[j]) : const SizedBox()),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Widget _button(BuildContext context, MenuItem item) {
    final (icon, label, path) = item;
    return Semantics(
      button: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.md),
        // A place that is a bottom tab is switched to; anything else opens on top of this screen.
        onTap: () => PanelTabs.rootPaths.contains(path) ? context.go(path) : context.push(path),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 2, vertical: AppSpacing.sm),
          child: Column(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
                child: Icon(icon, color: AppColors.primaryDark, size: 24),
              ),
              const SizedBox(height: 6),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.small.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w600),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
