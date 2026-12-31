import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/location_helper.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/entrance.dart';
import '../../../core/widgets/pressable.dart';
import '../../../services/agent_shop_service.dart';

/// The first screen after scanning a partner's QR: what the person came for decides which account they open.
/// Buy and Rent lead to the buyer sign-in and the shop, Sell and Rent Out to the owner's form,
/// Channel Partner to the partner registration.
class ScanChoiceScreen extends StatelessWidget {
  const ScanChoiceScreen({super.key, required this.agentCode, required this.shop});

  final String agentCode;
  final String shop;

  void _buyer(BuildContext context, String choice) {
    unawaited(_tellNearbyPartners());
    context.push(RoutePaths.shopPayPath(agentCode, choice));
  }

  void _owner(BuildContext context, String purpose) =>
      context.push('${RoutePaths.ownerStart}?purpose=$purpose&partner=${Uri.encodeQueryComponent(agentCode)}');

  /// Lets nearby channel partners know a buyer just scanned this QR. Silent on any failure (no location
  /// permission, offline): never shown to the buyer.
  Future<void> _tellNearbyPartners() async {
    final position = await getCurrentLocation();
    if (position == null) return;
    await AgentShopService(ApiClient.instance.dio).sendNearbyAlert(agentCode, latitude: position.latitude, longitude: position.longitude);
  }

  @override
  Widget build(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    final cards = [
      _ChoiceCard('Buy', 'I want to buy a property', Icons.home_rounded, AppColors.clayBlue, () => _buyer(context, 'buy')),
      _ChoiceCard('Rent', 'I need a property on rent', Icons.apartment_rounded, AppColors.clayGreen, () => _buyer(context, 'rent')),
      _ChoiceCard('Sell', 'I want to sell my property', Icons.currency_rupee_rounded, AppColors.clayRed, () => _owner(context, 'SELL')),
      _ChoiceCard('Rent Out', 'I want to rent out my property', Icons.add_home_work_rounded, AppColors.clayPurple, () => _owner(context, 'RENT')),
      // The scanned partner is the one who referred them.
      _ChoiceCard('Channel Partner', 'I want to join as a Channel Partner', Icons.handshake_outlined, AppColors.clayYellow, () => context.push('${RoutePaths.agentRegister}?ref=${Uri.encodeQueryComponent(agentCode)}')),
    ];
    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: const BackAppBar(title: Text('Partner QR')),
      body: ListView(
        padding: EdgeInsets.fromLTRB(h, AppSpacing.s20, h, AppSpacing.lg),
        children: [
          if (shop.isNotEmpty) Text(shop, style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
          const SizedBox(height: AppSpacing.xs),
          Text('What do you want to do?', style: AppTextStyles.h1),
          const SizedBox(height: AppSpacing.xs),
          Text('Choose one and your account opens for it.', style: AppTextStyles.body),
          const SizedBox(height: AppSpacing.s20),
          for (final card in cards) Padding(padding: const EdgeInsets.only(bottom: AppSpacing.md), child: Entrance(child: card)),
        ],
      ),
    );
  }
}

/// A clay slab: the darker side shows below the face, and the face's soft glow rounds the edge between them.
class _ChoiceCard extends StatelessWidget {
  const _ChoiceCard(this.label, this.text, this.icon, this.colors, this.onTap);

  final String label;
  final String text;
  final IconData icon;
  final List<Color> colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final [face, side] = colors;
    final radius = BorderRadius.circular(AppRadius.xl);
    return Pressable(
      child: DecoratedBox(
        decoration: BoxDecoration(borderRadius: radius, boxShadow: const [BoxShadow(color: AppColors.scrimDark, blurRadius: 16, spreadRadius: -8, offset: Offset(0, 12))]),
        child: ClipRRect(
          borderRadius: radius,
          child: ColoredBox(
            color: side,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(3, 3, 3, 11),
              child: DecoratedBox(
                decoration: BoxDecoration(color: face, borderRadius: radius, boxShadow: [BoxShadow(color: face, blurRadius: 5, spreadRadius: 2)]),
                child: Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    borderRadius: radius,
                    onTap: onTap,
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Row(
                        children: [
                          Container(
                            width: 56,
                            height: 56,
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(AppRadius.lg),
                              boxShadow: [BoxShadow(color: side, offset: const Offset(0, 4))],
                            ),
                            child: Icon(icon, size: 28, color: side),
                          ),
                          const SizedBox(width: AppSpacing.md),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(label, style: AppTextStyles.h1),
                                Text(text, style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w600)),
                              ],
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          const Icon(Icons.arrow_forward_rounded, color: AppColors.textPrimary),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
