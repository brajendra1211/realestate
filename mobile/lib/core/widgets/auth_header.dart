import 'package:flutter/material.dart';

import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import 'entrance.dart';

/// The heading of every sign-in screen; the logo stands above it in the bar (see BackAppBar.logo).
class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key, required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => Entrance(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: AppTextStyles.display),
            const SizedBox(height: AppSpacing.xs),
            Text(subtitle, style: AppTextStyles.body),
          ],
        ),
      );
}
