import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/app_brand.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/utils/error_messages.dart';
import '../../core/widgets/app_avatar.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/brand_page.dart';
import '../../core/widgets/menu_section.dart';
import '../../core/widgets/my_plan_cards.dart';
import '../../providers/agent_auth_provider.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/auth_service.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final agentAuth = context.watch<AgentAuthProvider>();
    final customerAuth = context.watch<CustomerAuthProvider>();

    // NextAuth holds one session per cookie jar, so at most one role is signed in.
    final signedIn = agentAuth.isLoggedIn || customerAuth.isBuyer || customerAuth.isInvestor || customerAuth.isOwner;

    Future<void> logout() async {
      if (agentAuth.isLoggedIn) {
        await agentAuth.logout();
      } else {
        await customerAuth.logout();
      }
      if (context.mounted) context.go(RoutePaths.home);
    }

    Future<void> deleteAccount() async {
      final sure = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Delete your account?'),
          content: const Text(
            'This permanently erases your profile and you will not be able to sign in again. '
            'Payments and records that other people depend on are kept, without your personal details. This cannot be undone.',
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              style: TextButton.styleFrom(foregroundColor: AppColors.error),
              child: const Text('Delete my account'),
            ),
          ],
        ),
      );
      if (sure != true || !context.mounted) return;
      final messenger = ScaffoldMessenger.of(context);
      try {
        await context.read<AuthService>().deleteAccount();
        if (agentAuth.isLoggedIn) {
          await agentAuth.logout();
        } else {
          await customerAuth.logout();
        }
        if (context.mounted) context.go(RoutePaths.home);
        messenger.showSnackBar(const SnackBar(content: Text('Your account has been deleted.')));
      } on ApiException catch (e) {
        messenger.showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
      } catch (_) {
        messenger.showSnackBar(const SnackBar(content: Text('Could not delete your account. Please try again.')));
      }
    }

    // Opens inside the app (Chrome Custom Tab / Safari view) with a Close button, so the person never leaves Pronesto.
    Future<void> openLink(String path) async {
      final uri = Uri.parse('${ApiClient.baseUrl}$path');
      try {
        if (await launchUrl(uri, mode: LaunchMode.inAppBrowserView)) return;
      } catch (_) {}
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }

    final (role, icon) = agentAuth.isLoggedIn
        ? ('Channel Partner', Icons.badge_outlined)
        : customerAuth.isOwner
            ? ('Property Owner', Icons.home_work_outlined)
            : customerAuth.isInvestor
                ? ('Referral Partner', Icons.trending_up)
                : ('Buyer', Icons.person_outline);
    final name = agentAuth.isLoggedIn ? agentAuth.name : customerAuth.name;
    final contact = agentAuth.isLoggedIn ? agentAuth.email : customerAuth.phone ?? customerAuth.email;

    return BrandPage(
      actions: [
        if (signedIn) IconButton(icon: const Icon(Icons.logout), tooltip: 'Log out', onPressed: logout),
      ],
      header: signedIn
          ? _ProfileHeader(name: name ?? role, contact: contact, role: role, icon: icon)
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Welcome', style: AppTextStyles.display.copyWith(color: AppColors.onNight)),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'Log in to unlock homes, list a property or run your partner shop.',
                  style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted),
                ),
              ],
            ),
      children: [
        if (signedIn)
          _Rows(title: 'Updates', rows: [
            _Row(Icons.notifications_active_outlined, 'Notifications', 'Everything new, saved in one place', () => context.push(RoutePaths.notifications)),
          ]),
        if (agentAuth.isLoggedIn)
          for (final (title, items) in _partnerMenu) MenuSection(title: title, items: items)
        else if (customerAuth.isOwner)
          const MenuSection(title: 'My property', items: _ownerMenu)
        else if (customerAuth.isInvestor)
          const MenuSection(title: 'My referrals', items: _investorMenu)
        else if (customerAuth.isBuyer) ...[
          const MenuSection(title: 'My home search', items: _buyerMenu),
          const MenuSection(title: 'Sell or rent out', items: _ownerMenu),
        ] else ...[
          _Rows(title: 'Log in as', rows: [
            _Row(Icons.person_outline, 'Buyer', 'Find and unlock homes with an OTP', () => context.push(RoutePaths.buyerLogin)),
            _Row(Icons.home_work_outlined, 'Property Owner', 'Follow the property you listed', () => context.push(RoutePaths.ownerLogin)),
            _Row(Icons.badge_outlined, 'Channel Partner', 'Buzzer, listings and your wallet', () => context.push(RoutePaths.agentLogin)),
            _Row(Icons.trending_up, 'Referral Partner', 'Your referrals and earnings', () => context.push(RoutePaths.investorLogin)),
          ]),
          _Rows(title: 'New here?', rows: [
            _Row(Icons.add_home_work_outlined, 'List your property', '₹249 for 30 days, checked on site by a partner', () => context.go(RoutePaths.ownerStart)),
            _Row(Icons.handshake_outlined, 'Become a Channel Partner', 'Register your shop and start getting buzzers', () => context.push(RoutePaths.agentRegister)),
          ]),
        ],
        if (signedIn && !customerAuth.isInvestor) ...[
          MyPlanCards(key: ValueKey(agentAuth.userId ?? customerAuth.userId)),
          const SizedBox(height: AppSpacing.xs),
        ],
        _Rows(title: 'Help', rows: [
          _Row(Icons.support_agent_outlined, 'Help & support', 'Raise a ticket. We reply within 2 hours.', () => context.push(RoutePaths.support)),
          _Row(Icons.verified_user_outlined, 'Privacy policy', 'How we use your information', () => openLink('/privacy-policy')),
          _Row(Icons.description_outlined, 'Terms & conditions', 'The rules for using ${AppBrand.name}', () => openLink('/terms')),
        ]),
        if (signedIn) ...[
          AppButton(label: 'Log out', icon: Icons.logout, variant: AppButtonVariant.secondary, expand: true, onPressed: logout),
          const SizedBox(height: AppSpacing.xs),
          TextButton(
            onPressed: deleteAccount,
            style: TextButton.styleFrom(foregroundColor: AppColors.errorDark),
            child: const Text('Delete my account'),
          ),
        ],
      ],
    );
  }
}

const _buyerMenu = <MenuItem>[
  (Icons.dashboard_outlined, 'My activity', RoutePaths.buyerDashboard),
  (Icons.shopping_cart_outlined, 'My cart', RoutePaths.buyerCart),
  (Icons.payments_outlined, 'Payments', RoutePaths.buyerPayments),
  (Icons.travel_explore_outlined, 'My requirements', RoutePaths.buyerMyRequirements),
  (Icons.notifications_active_outlined, 'Post my requirement', RoutePaths.buyerDispatch),
  (Icons.qr_code_scanner_rounded, 'Scan partner QR', RoutePaths.qrScanner),
  (Icons.emoji_events_outlined, 'Partner ranking', RoutePaths.leaderboard),
];

const _ownerMenu = <MenuItem>[
  (Icons.home_work_outlined, 'My request', RoutePaths.ownerStatus),
  (Icons.add_home_work_outlined, 'List a property', RoutePaths.ownerStart),
];

const _investorMenu = <MenuItem>[
  (Icons.trending_up, 'My earnings', RoutePaths.investorDashboard),
  (Icons.folder_outlined, 'Documents', RoutePaths.investorDocuments),
];

/// Everything a channel partner has, by what it is for.
const _partnerMenu = <(String, List<MenuItem>)>[
  ('Leads and visits', [
    (Icons.notifications_active_outlined, 'Owner requests', RoutePaths.agentOwnerRequests),
    (Icons.person_search_outlined, 'Buyer leads', RoutePaths.agentBuyerLeads),
    (Icons.search, 'Search properties', RoutePaths.agentFind),
    (Icons.event_available_outlined, 'Appointments', RoutePaths.agentAppointments),
    (Icons.qr_code_scanner_outlined, 'Visits', RoutePaths.agentVisits),
    (Icons.receipt_long_outlined, 'Requirement board', RoutePaths.agentRequirementBoard),
    (Icons.person_add_outlined, 'Leads & invites', RoutePaths.agentProspects),
    (Icons.star_border, 'Gold feed', RoutePaths.agentGoldListings),
    (Icons.flag_outlined, 'Daily task', RoutePaths.agentTasks),
  ]),
  ('Money', [
    (Icons.payments_outlined, 'Earnings & payments', RoutePaths.agentPayouts),
    (Icons.account_balance_wallet_outlined, 'Commissions', RoutePaths.agentCommissions),
    (Icons.event_outlined, 'Bookings', RoutePaths.agentBookings),
    (Icons.workspace_premium_outlined, 'Subscription', RoutePaths.agentSubscription),
  ]),
  ('Partners', [
    (Icons.handshake_outlined, 'B2B deals', RoutePaths.agentDeals),
    (Icons.campaign_outlined, 'B2B broadcast', RoutePaths.agentBroadcast),
    (Icons.groups_outlined, 'Referral partners', RoutePaths.agentInvestors),
    (Icons.emoji_events_outlined, 'Ranking', RoutePaths.leaderboard),
  ]),
  ('My shop', [
    (Icons.storefront_outlined, 'My profile', RoutePaths.agentProfile),
    (Icons.qr_code_2_rounded, 'Shop QR code', RoutePaths.agentShopQr),
    (Icons.apartment_outlined, 'My listings', RoutePaths.agentListings),
    (Icons.add_home_work_outlined, 'List a property', RoutePaths.agentSelfListings),
    (Icons.description_outlined, 'Brochures', RoutePaths.agentBrochures),
    (Icons.folder_outlined, 'Documents', RoutePaths.agentDocuments),
    (Icons.reviews_outlined, 'Ratings', RoutePaths.agentRatings),
    (Icons.hourglass_top, '60-day cycle', RoutePaths.agentCycle),
    (Icons.summarize_outlined, 'Digest', RoutePaths.agentDigest),
    (Icons.settings_outlined, 'Settings', RoutePaths.agentSettings),
    (Icons.travel_explore_outlined, 'Public home', RoutePaths.home),
  ]),
];

/// Who is signed in: picture, name, how to reach them and as what.
class _ProfileHeader extends StatelessWidget {
  const _ProfileHeader({required this.name, required this.contact, required this.role, required this.icon});

  final String name;
  final String? contact;
  final String role;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: AppColors.primaryNeon, width: 2)),
            child: AppAvatar(name: name, size: 68),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, maxLines: 2, overflow: TextOverflow.ellipsis, style: AppTextStyles.h1.copyWith(color: AppColors.onNight)),
                if (contact != null) Text(contact!, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppTextStyles.caption.copyWith(color: AppColors.onNightMuted)),
                const SizedBox(height: AppSpacing.sm),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(color: AppColors.nightRaised, borderRadius: BorderRadius.circular(AppRadius.pill)),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(icon, size: 15, color: AppColors.primaryNeon),
                      const SizedBox(width: 6),
                      Text(role, style: AppTextStyles.small.copyWith(color: AppColors.onNight, fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      );
}

class _Row {
  const _Row(this.icon, this.title, this.note, this.onTap);

  final IconData icon;
  final String title;
  final String note;
  final VoidCallback onTap;
}

/// A titled card of rows with a line between them.
class _Rows extends StatelessWidget {
  const _Rows({required this.title, required this.rows});

  final String title;
  final List<_Row> rows;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.s12),
        child: AppCard(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, AppSpacing.xs),
                child: Text(title, style: AppTextStyles.h3),
              ),
              for (final r in rows)
                ListTile(
                  onTap: r.onTap,
                  leading: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
                    child: Icon(r.icon, color: AppColors.primaryDark, size: 22),
                  ),
                  title: Text(r.title),
                  subtitle: Text(r.note),
                  trailing: const Icon(Icons.chevron_right, color: AppColors.textMuted),
                ),
            ],
          ),
        ),
      );
}
