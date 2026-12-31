import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_brand.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/share_link_sheet.dart';
import '../../../models/agent_profile.dart';
import '../../../services/agent_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_button.dart';

class AgentMyQrScreen extends StatefulWidget {
  const AgentMyQrScreen({super.key});

  @override
  State<AgentMyQrScreen> createState() => _AgentMyQrScreenState();
}

class _AgentMyQrScreenState extends State<AgentMyQrScreen> {
  late final AgentService _service;
  late Future<AgentProfile> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentService(ApiClient.instance.dio);
    _future = _service.me();
  }

  void _copyToClipboard(String text, String label) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label copied to clipboard!'),
        backgroundColor: AppColors.success,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _shareOnWhatsApp(AgentProfile profile) {
    final code = profile.agentCode ?? '';
    final shopUrl = '${ApiClient.baseUrl}/shop/$code';
    final phone = profile.alternatePhone ?? '';
    final message = '''*REAL ESTATE CONSULTANT*
*${profile.shopName ?? 'Authorized Agency'}*
Channel Partner Code: *$code*
📍 ${profile.shopAddress ?? profile.city ?? 'Ghaziabad / NCR'}${phone.isEmpty ? '' : '\n📞 Contact: $phone'}

Scan QR or click below to view all my available verified properties:
🔗 $shopUrl''';

    return shareOnWhatsApp(context, message);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.night,
      appBar: BackAppBar(
        title: const Text('My Shop QR Code'),
      ),
      body: FutureBuilder<AgentProfile>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const BrandLoader();
          }
          if (snapshot.hasError) {
            final message = snapshot.error is ApiException
                ? errorMessageFor(snapshot.error as ApiException)
                : 'Failed to load channel partner profile.';
            return Center(
              child: ErrorView(
                message: message,
                onRetry: () => setState(() { _future = _service.me(); }),
              ),
            );
          }

          final profile = snapshot.data!;
          final agentCode = profile.agentCode;

          if (agentCode == null || agentCode.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.xl),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.qr_code_2_rounded, size: 64, color: AppColors.primaryLight),
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      'Channel Partner Code Pending',
                      style: AppTextStyles.h1.copyWith(fontWeight: FontWeight.bold, color: AppColors.surface),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    const Text(
                      'Your profile is currently awaiting admin verification or Prime activation. Your unique Shop QR Code will appear here as soon as your Channel Partner Code is assigned.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: AppColors.surface, height: 1.5),
                    ),
                  ],
                ),
              ),
            );
          }

          final qrImageUrl = '${ApiClient.baseUrl}/api/agent/qr?code=$agentCode&format=png';
          final publicShopUrl = '${ApiClient.baseUrl}/shop/$agentCode';

          return SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20, vertical: AppSpacing.md),
            child: Column(
              children: [
                // Standee Card
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(AppRadius.xl),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.textPrimary.withValues(alpha: 0.35),
                        blurRadius: 20,
                        offset: const Offset(0, 10),
                      ),
                    ],
                  ),
                  child: Column(
                    children: [
                      // Badge
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                        decoration: BoxDecoration(
                          color: AppColors.background,
                          borderRadius: BorderRadius.circular(AppRadius.xl),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.verified, color: AppColors.primaryDark, size: 16),
                            const SizedBox(width: AppSpacing.sm),
                            Text(
                              'Verified Partner Standee',
                              style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold, color: AppColors.primaryDark),
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: AppSpacing.md),

                      // Shop Name & Details
                      Text(
                        profile.shopName ?? 'Channel Partner Property Shop',
                        textAlign: TextAlign.center,
                        style: AppTextStyles.h1.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        profile.shopAddress ?? profile.city ?? 'Authorized Real Estate Office',
                        textAlign: TextAlign.center,
                        style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
                      ),

                      const SizedBox(height: AppSpacing.s20),

                      // Scannable QR Code Image container
                      Container(
                        width: 220,
                        height: 220,
                        padding: const EdgeInsets.all(AppSpacing.s12),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(AppRadius.xl),
                          border: Border.all(color: AppColors.textPrimary, width: 3),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.textMuted.withValues(alpha: 0.15),
                              blurRadius: 10,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: CachedNetworkImage(
                          imageUrl: qrImageUrl,
                          placeholder: (context, url) => const Center(
                            child: CircularProgressIndicator(color: AppColors.textPrimary),
                          ),
                          errorWidget: (context, url, error) => Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.qr_code_2, size: 48, color: AppColors.textMuted),
                                const SizedBox(height: AppSpacing.xs),
                                Text(
                                  agentCode,
                                  style: const TextStyle(fontWeight: FontWeight.bold),
                                ),
                              ],
                            ),
                          ),
                          fit: BoxFit.contain,
                        ),
                      ),

                      const SizedBox(height: AppSpacing.md),

                      // Agent Code Pill
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                        decoration: BoxDecoration(
                          color: AppColors.background,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'Code: ',
                              style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
                            ),
                            Text(
                              agentCode,
                              style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.bold, color: AppColors.textSecondary, letterSpacing: 0.5),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            InkWell(
                              onTap: () => _copyToClipboard(agentCode, 'Channel Partner code'),
                              child: const Icon(Icons.copy, size: 16, color: AppColors.primaryDark),
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: AppSpacing.md),

                      // Notice
                      Container(
                        padding: const EdgeInsets.all(AppSpacing.s12),
                        decoration: BoxDecoration(
                          color: AppColors.background,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('💡', style: AppTextStyles.h3),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Text(
                                'Customers scan this QR code with any mobile camera or the ${AppBrand.name} app, pay the one-time buyer fee, and immediately see your verified contact & all properties.',
                                style: AppTextStyles.small.copyWith(color: AppColors.textSecondary, height: 1.4),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: AppSpacing.s20),

                // Action 1: View Public Shop Preview
                AppButton(
                  label: 'Preview My Public Storefront',
                  icon: Icons.storefront_rounded,
                  expand: true,
                  onPressed: () => context.push(RoutePaths.agentShopPath(agentCode)),
                ),

                const SizedBox(height: AppSpacing.s12),

                // Row of Action 2 & 3: Copy Link & Share WhatsApp
                Row(
                  children: [
                    Expanded(
                      child: AppButton(
                        label: 'Copy Link',
                        icon: Icons.link_rounded,
                        variant: AppButtonVariant.secondary,
                        onPressed: () => _copyToClipboard(publicShopUrl, 'Shop URL'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.s12),
                    Expanded(
                      child: AppButton(
                        label: 'WhatsApp',
                        icon: Icons.share_rounded,
                        variant: AppButtonVariant.secondary,
                        onPressed: () => _shareOnWhatsApp(profile),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: AppSpacing.lg),
              ],
            ),
          );
        },
      ),
    );
  }
}
