import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';

/// Round avatar: shows the photo when there is one, otherwise the person's initials on the logo's blue.
class AppAvatar extends StatelessWidget {
  const AppAvatar({super.key, this.name = '', this.imageUrl, this.size = 44});

  final String name;
  final String? imageUrl;
  final double size;

  String get _initials {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    final first = parts.first[0];
    final last = parts.length > 1 ? parts.last[0] : '';
    return (first + last).toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final hasImage = imageUrl != null && imageUrl!.isNotEmpty;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: hasImage ? null : AppColors.gradientPrimary,
        color: hasImage ? AppColors.primaryLight : null,
        image: hasImage ? DecorationImage(image: NetworkImage(imageUrl!), fit: BoxFit.cover) : null,
      ),
      child: hasImage
          ? null
          : Text(_initials, style: AppTextStyles.bodyBold.copyWith(color: AppColors.textOnPrimary, fontSize: size * 0.34, height: 1)),
    );
  }
}
