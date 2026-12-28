import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/widgets/entrance.dart';
import '../../core/widgets/house_icon.dart';

/// The Activity tab before anybody has signed in. Signed-in people are sent to their own page by the router.
class ActivityScreen extends StatelessWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const BackAppBar(title: Text('Activity')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            children: [
              const HouseIcon(icon: Icons.receipt_long_outlined),
              const SizedBox(height: AppSpacing.lg),
              Entrance(child: Text('Your visits, requests and payments', textAlign: TextAlign.center, style: AppTextStyles.h1)),
              const SizedBox(height: AppSpacing.sm),
              Entrance(
                child: Text(
                  'Log in to follow the homes you unlocked, the visits you booked or the property you listed.',
                  textAlign: TextAlign.center,
                  style: AppTextStyles.body,
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              Entrance(
                child: AppButton(label: 'Log in as a buyer', icon: Icons.person_outline, expand: true, onPressed: () => context.push(RoutePaths.buyerLogin)),
              ),
              const SizedBox(height: AppSpacing.sm),
              Entrance(
                child: AppButton(
                  label: 'Log in as an owner',
                  icon: Icons.home_work_outlined,
                  variant: AppButtonVariant.secondary,
                  expand: true,
                  onPressed: () => context.push(RoutePaths.ownerLogin),
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextButton(
                onPressed: () => context.go(RoutePaths.account),
                child: Text('Other ways to log in', style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
