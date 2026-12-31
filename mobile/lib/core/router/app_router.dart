import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/account/account_screen.dart';
import '../../features/account/activity_screen.dart';
import '../../features/agent/find/agent_find_screen.dart';
import '../../features/agent/tasks/daily_task_screen.dart';
import '../../features/agent/prospects/agent_prospects_screen.dart';
import '../../features/agent/self_listing/agent_self_listing_screen.dart';
import '../../features/agent/appointments/agent_appointments_screen.dart';
import '../../features/agent/auth/agent_forgot_password_screen.dart';
import '../../features/agent/auth/agent_login_screen.dart';
import '../../features/agent/auth/agent_register_screen.dart';
import '../../features/agent/auth/agent_verify_screen.dart';
import '../../features/agent/broadcast/agent_broadcast_list_screen.dart';
import '../../features/agent/broadcast/broadcast_detail_chat_screen.dart';
import '../../features/agent/requirements/requirement_board_screen.dart';
import '../../features/buyer/dispatch/my_requirements_screen.dart';
import '../../features/agent/commissions/agent_commissions_screen.dart';
import '../../features/agent/cycle/agent_cycle_screen.dart';
import '../../features/agent/deals/agent_deals_list_screen.dart';
import '../../features/agent/dashboard/agent_dashboard_screen.dart';
import '../../features/agent/digest/agent_digest_screen.dart';
import '../../features/agent/office_visits/agent_office_visits_screen.dart';
import '../../features/agent/requirements/agent_requirements_screen.dart';
import '../../features/buyer/cart/buyer_cart_screen.dart';
import '../../features/agent/dispatch/agent_dispatch_list_screen.dart';
import '../../features/agent/documents/agent_documents_screen.dart';
import '../../features/agent/gold_listings/agent_gold_listings_screen.dart';
import '../../features/agent/investors/agent_investors_screen.dart';
import '../../features/agent/listings/agent_listings_screen.dart';
import '../../features/agent/payouts/agent_payouts_screen.dart';
import '../../features/agent/bookings/agent_bookings_screen.dart';
import '../../features/agent/profile/agent_profile_screen.dart';
import '../../features/agent/qr/agent_my_qr_screen.dart';
import '../../features/agent/ratings/agent_ratings_screen.dart';
import '../../features/agent/ring/incoming_ring_screen.dart';
import '../../features/agent/subscription/agent_subscription_screen.dart';
import '../../features/agent/settings/agent_settings_screen.dart';
import '../../features/agent/visits/agent_visits_screen.dart';
import '../../features/buyer/auth/buyer_login_screen.dart';
import '../../features/buyer/auth/buyer_verify_screen.dart';
import '../../features/buyer/dashboard/buyer_dashboard_screen.dart';
import '../../features/buyer/direct_visit/direct_visit_screen.dart';
import '../../features/buyer/dispatch/buy_requirement_screen.dart';
import '../../features/buyer/gold_listing/gold_listing_screen.dart';
import '../../features/buyer/payments/buyer_payments_screen.dart';
import '../../features/consumer/home/home_screen.dart';
import '../../features/consumer/leaderboard/leaderboard_screen.dart';
import '../../features/consumer/listing_detail/listing_detail_screen.dart';
import '../../features/consumer/qr_scanner/agent_qr_scanner_screen.dart';
import '../../features/consumer/qr_scanner/scan_choice_screen.dart';
import '../../features/consumer/agent_shop/agent_shop_screen.dart';
import '../../features/consumer/rating/rate_agent_screen.dart';
import '../../features/consumer/search/search_screen.dart';
import '../../features/consumer/search/widgets/listing_card.dart';
import '../../features/investor/auth/investor_login_screen.dart';
import '../../features/investor/auth/investor_verify_screen.dart';
import '../../features/investor/dashboard/investor_dashboard_screen.dart';
import '../../features/investor/documents/investor_documents_screen.dart';
import '../../features/agent/brochures/agent_brochures_screen.dart';
import '../../features/agent/buyer_leads/agent_buyer_leads_screen.dart';
import '../../features/agent/owner_requests/agent_owner_requests_screen.dart';
import '../../features/owner/owner_details_screen.dart';
import '../../features/support/support_screen.dart';
import '../../features/notifications/notifications_screen.dart';
import '../../features/owner/owner_login_screen.dart';
import '../../features/owner/owner_start_screen.dart';
import '../../features/owner/owner_status_screen.dart';
import '../../features/splash/splash_screen.dart';
import '../../providers/agent_auth_provider.dart';
import '../../providers/customer_auth_provider.dart';
import '../widgets/app_shell.dart';
import 'route_paths.dart';
import '../widgets/app_button.dart';
import '../widgets/back_app_bar.dart';
import '../widgets/empty_state.dart';

/// Routes needing an authenticated agent session. Anything under
/// `/agent/*` except login/register is gated here.
const _agentAuthRequiredPrefixes = [
  RoutePaths.agentDashboard,
  RoutePaths.agentProfile,
  RoutePaths.agentListings,
  RoutePaths.agentCommissions,
  RoutePaths.agentInvestors,
  RoutePaths.agentDocuments,
  RoutePaths.agentDispatch,
  RoutePaths.agentAppointments,
  RoutePaths.agentBroadcast,
  RoutePaths.agentRequirementBoard,
  RoutePaths.agentTasks,
  RoutePaths.agentFind,
  RoutePaths.agentVisits,
  RoutePaths.agentSettings,
  RoutePaths.agentPayouts,
  RoutePaths.agentBookings,
  RoutePaths.agentRatings,
  RoutePaths.agentDigest,
  RoutePaths.agentOfficeVisits,
  RoutePaths.agentRequirements,
  RoutePaths.agentGoldListings,
  RoutePaths.agentMore,
  RoutePaths.agentSubscription,
  RoutePaths.agentCycle,
  RoutePaths.agentDeals,
  RoutePaths.agentShopQr,
  RoutePaths.incomingRing,
  RoutePaths.agentOwnerRequests,
  RoutePaths.agentBuyerLeads,
  RoutePaths.agentBrochures,
  RoutePaths.agentProspects,
  RoutePaths.agentSelfListings,
];

/// Routes needing an authenticated buyer session, gated the same way as
/// [_agentAuthRequiredPrefixes].
const _buyerAuthRequiredPrefixes = [
  RoutePaths.buyerDashboard,
  RoutePaths.buyerDirectVisit,
  RoutePaths.buyerGoldListing,
  RoutePaths.buyerMyRequirements,
  RoutePaths.buyerCart,
  RoutePaths.buyerPayments,
];

GoRouter buildAppRouter(AgentAuthProvider agentAuth, CustomerAuthProvider customerAuth) {
  return GoRouter(
    initialLocation: RoutePaths.splash,
    refreshListenable: Listenable.merge([agentAuth, customerAuth]),
    errorBuilder: (context, state) => Scaffold(
      appBar: const BackAppBar.logo(),
      body: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const EmptyState(message: 'This page is not available.'),
          AppButton(label: 'Go to Home', icon: Icons.home_rounded, onPressed: () => context.go(RoutePaths.home)),
        ],
      ),
    ),
    redirect: (context, state) {
      final location = state.uri.toString();

      final needsAgentAuth = _agentAuthRequiredPrefixes.any((prefix) => location.startsWith(prefix));
      if (needsAgentAuth && !agentAuth.isLoggedIn) {
        return '${RoutePaths.agentLogin}?from=$location';
      }

      final needsBuyerAuth = _buyerAuthRequiredPrefixes.any((prefix) => location.startsWith(prefix));
      if (needsBuyerAuth && !customerAuth.isBuyer) {
        return '${RoutePaths.buyerLogin}?from=$location';
      }
      if (location.startsWith(RoutePaths.ownerStatus) && !customerAuth.isOwner && !customerAuth.isBuyer) {
        return RoutePaths.ownerLogin;
      }
      if ((location.startsWith(RoutePaths.investorDashboard) ||
              location.startsWith(RoutePaths.investorDocuments)) &&
          !customerAuth.isInvestor) {
        return RoutePaths.investorLogin;
      }

      // The Activity tab is one place in the bar; what it opens depends on who is signed in.
      if (location == RoutePaths.activity) {
        if (customerAuth.isBuyer) return RoutePaths.buyerDashboard;
        if (customerAuth.isOwner) return RoutePaths.ownerStatus;
        if (customerAuth.isInvestor) return RoutePaths.investorDashboard;
        if (agentAuth.isLoggedIn) return RoutePaths.agentDashboard;
      }

      return null;
    },
    routes: [
      GoRoute(path: RoutePaths.splash, builder: (context, state) => const SplashScreen()),
      // Full screen, without the bar: an incoming buzzer and the camera.
      GoRoute(
        path: RoutePaths.incomingRing,
        builder: (context, state) => IncomingRingScreen(
          propertyId: state.uri.queryParameters['propertyId'] ?? '',
          silent: state.uri.queryParameters['silent'] == '1',
          propertyTitle: state.uri.queryParameters['propertyTitle'] ?? '',
          buyerName: state.uri.queryParameters['buyerName'] ?? '',
          buyerPhone: state.uri.queryParameters['buyerPhone'] ?? '',
          propertyWhere: state.uri.queryParameters['propertyWhere'] ?? '',
          propertyPrice: state.uri.queryParameters['propertyPrice'] ?? '',
          propertyKind: state.uri.queryParameters['propertyKind'] ?? '',
          listedBy: state.uri.queryParameters['listedBy'] ?? '',
        ),
      ),
      GoRoute(
        path: RoutePaths.qrScanner,
        builder: (context, state) => AgentQrScannerScreen(code: state.uri.queryParameters['code'], choice: state.uri.queryParameters['for']),
      ),
      ShellRoute(
        builder: (context, state, child) => AppShell(child: child),
        routes: [
          _tab(RoutePaths.activity, const ActivityScreen()),
          GoRoute(path: RoutePaths.buyerLogin, builder: (context, state) => const BuyerLoginScreen()),
          GoRoute(
            path: RoutePaths.buyerVerify,
            builder: (context, state) => BuyerVerifyScreen(
              identifier: state.uri.queryParameters['identifier'] ?? '',
              channel: state.uri.queryParameters['channel'] ?? 'EMAIL',
              from: state.uri.queryParameters['from'],
              panel: state.uri.queryParameters['panel'] ?? 'buyer',
              name: state.uri.queryParameters['name'],
            ),
          ),
          GoRoute(path: RoutePaths.support, builder: (context, state) => const SupportScreen()),
          GoRoute(path: RoutePaths.notifications, builder: (context, state) => const NotificationsScreen()),
          // Buy / Rent requirement: open to everyone, the number is verified on the form itself.
          GoRoute(
            path: RoutePaths.buyerDispatch,
            builder: (context, state) => BuyRequirementScreen(
              rent: state.uri.queryParameters['purpose'] != 'BUY',
              initialPropertyType: state.uri.queryParameters['propertyType'],
              initialMin: int.tryParse(state.uri.queryParameters['min'] ?? ''),
              initialMax: int.tryParse(state.uri.queryParameters['max'] ?? ''),
            ),
          ),
          GoRoute(path: RoutePaths.ownerLogin, builder: (context, state) => const OwnerLoginScreen()),
          GoRoute(path: RoutePaths.investorLogin, builder: (context, state) => const InvestorLoginScreen()),
          GoRoute(
            path: RoutePaths.investorVerify,
            builder: (context, state) => InvestorVerifyScreen(
              identifier: state.uri.queryParameters['identifier'] ?? '',
              channel: state.uri.queryParameters['channel'] ?? 'EMAIL',
            ),
          ),
          GoRoute(path: RoutePaths.agentLogin, builder: (context, state) => const AgentLoginScreen()),
          GoRoute(
            path: RoutePaths.agentForgotPassword,
            builder: (context, state) => const AgentForgotPasswordScreen(),
          ),
          GoRoute(
            path: RoutePaths.agentVerify,
            builder: (context, state) => AgentVerifyScreen(
              identifier: state.uri.queryParameters['identifier'] ?? '',
              channel: state.uri.queryParameters['channel'] ?? 'EMAIL',
              from: state.uri.queryParameters['from'],
            ),
          ),
          GoRoute(path: RoutePaths.agentRegister, builder: (context, state) => AgentRegisterScreen(referredBy: state.uri.queryParameters['ref'])),
          GoRoute(
            path: RoutePaths.listingDetail,
            builder: (context, state) => ListingDetailScreen(
              slug: state.pathParameters['slug']!,
              shop: state.uri.queryParameters['shop'],
              photo: state.extra is ListingPhoto ? state.extra as ListingPhoto : null,
            ),
          ),
          GoRoute(
            path: RoutePaths.rateAgent,
            builder: (context, state) => RateAgentScreen(agentCode: state.pathParameters['agentCode']!),
          ),
          GoRoute(
            path: RoutePaths.agentShop,
            builder: (context, state) => AgentShopScreen(agentCode: state.pathParameters['agentCode']!, choice: state.uri.queryParameters['for']),
          ),
          GoRoute(
            path: RoutePaths.scanChoice,
            builder: (context, state) => ScanChoiceScreen(agentCode: state.pathParameters['agentCode']!, shop: state.uri.queryParameters['shop'] ?? ''),
          ),
          _tab(RoutePaths.home, const HomeScreen()),
          _tab(RoutePaths.search, const SearchScreen()),
          GoRoute(path: RoutePaths.leaderboard, builder: (context, state) => const LeaderboardScreen()),
          _tab(RoutePaths.account, const AccountScreen()),
          _tab(RoutePaths.buyerDashboard, const BuyerDashboardScreen()),
          GoRoute(path: RoutePaths.buyerCart, builder: (context, state) => const BuyerCartScreen()),
          GoRoute(path: RoutePaths.buyerPayments, builder: (context, state) => const BuyerPaymentsScreen()),
          GoRoute(
            path: RoutePaths.buyerDirectVisit,
            builder: (context, state) => DirectVisitScreen(
              agentListingId: state.uri.queryParameters['agentListingId'] ?? '',
              propertyTitle: state.uri.queryParameters['title'],
            ),
          ),
          GoRoute(path: RoutePaths.buyerGoldListing, builder: (context, state) => const GoldListingScreen()),
          GoRoute(
            path: RoutePaths.buyerMyRequirements,
            builder: (context, state) => const MyRequirementsScreen(),
          ),
          _tab(RoutePaths.investorDashboard, const InvestorDashboardScreen()),
          GoRoute(
            path: RoutePaths.investorDocuments,
            builder: (context, state) => const InvestorDocumentsScreen(),
          ),
          GoRoute(
            path: RoutePaths.ownerStart,
            builder: (context, state) => OwnerStartScreen(
              initialPurpose: state.uri.queryParameters['purpose'],
              city: state.uri.queryParameters['city'],
              locality: state.uri.queryParameters['locality'],
              placePoint: state.uri.queryParameters['point'],
              propertyType: state.uri.queryParameters['propertyType'],
              business: state.uri.queryParameters['business'],
              bhk: int.tryParse(state.uri.queryParameters['bhk'] ?? ''),
              area: int.tryParse(state.uri.queryParameters['area'] ?? ''),
              landSize: state.uri.queryParameters['land'],
              price: int.tryParse(state.uri.queryParameters['price'] ?? ''),
              propertyStatus: state.uri.queryParameters['propertyStatus'],
              partnerCode: state.uri.queryParameters['partner'],
            ),
          ),
          _tab(RoutePaths.ownerStatus, const OwnerStatusScreen()),
          GoRoute(
            path: RoutePaths.ownerDetails,
            builder: (context, state) => OwnerDetailsScreen(token: state.pathParameters['token'] ?? ''),
          ),
          _tab(RoutePaths.agentDashboard, const AgentDashboardScreen()),
          // "More" is part of Profile now; old links keep working.
          GoRoute(path: RoutePaths.agentMore, redirect: (_, _) => RoutePaths.account),
          _tab(RoutePaths.agentOwnerRequests, const AgentOwnerRequestsScreen()),
          GoRoute(
            path: '${RoutePaths.agentOwnerRequests}/:id/details',
            builder: (context, state) => OwnerDetailsScreen(
              token: state.uri.queryParameters['token'] ?? '',
              requestId: state.pathParameters['id'],
              purpose: state.uri.queryParameters['purpose'] ?? 'RENT',
              initialType: state.uri.queryParameters['type'],
              owner: state.uri.queryParameters,
              saved: state.extra as Map<String, dynamic>?,
              asAgent: true,
            ),
          ),
          _tab(RoutePaths.agentBuyerLeads, const AgentBuyerLeadsScreen()),
          GoRoute(path: RoutePaths.agentBrochures, builder: (context, state) => const AgentBrochuresScreen()),
          GoRoute(path: RoutePaths.agentProspects, builder: (context, state) => const AgentProspectsScreen()),
          GoRoute(
            path: RoutePaths.agentSelfListings,
            builder: (context, state) => const AgentSelfListingScreen(),
          ),
          _tab(RoutePaths.agentListings, const AgentListingsScreen()),
          GoRoute(
            path: RoutePaths.agentDispatch,
            builder: (context, state) => const AgentDispatchListScreen(),
          ),
          GoRoute(path: RoutePaths.agentProfile, builder: (context, state) => const AgentProfileScreen()),
          GoRoute(
            path: RoutePaths.agentCommissions,
            builder: (context, state) => const AgentCommissionsScreen(),
          ),
          GoRoute(path: RoutePaths.agentInvestors, builder: (context, state) => const AgentInvestorsScreen()),
          GoRoute(path: RoutePaths.agentDocuments, builder: (context, state) => const AgentDocumentsScreen()),
          GoRoute(
            path: RoutePaths.agentAppointments,
            builder: (context, state) => const AgentAppointmentsScreen(),
          ),
          GoRoute(path: RoutePaths.agentTasks, builder: (context, state) => const DailyTaskScreen()),
          GoRoute(path: RoutePaths.agentFind, builder: (context, state) => const AgentFindScreen()),
          GoRoute(
            path: RoutePaths.agentRequirementBoard,
            builder: (context, state) => const RequirementBoardScreen(),
          ),
          GoRoute(
            path: RoutePaths.agentBroadcast,
            builder: (context, state) => AgentBroadcastListScreen(key: state.pageKey, nearby: state.uri.queryParameters['tab'] == 'nearby'),
          ),
          GoRoute(
            path: '${RoutePaths.agentBroadcast}/chat/:id/:agentId',
            builder: (context, state) {
              final label = state.uri.queryParameters['label'] ?? '';
              return BroadcastDetailChatScreen(
                key: ValueKey(state.uri.path),
                broadcastId: state.pathParameters['id']!,
                otherAgentId: state.pathParameters['agentId']!,
                otherAgentLabel: label.isEmpty ? 'Partner' : label,
              );
            },
          ),
          GoRoute(path: RoutePaths.agentVisits, builder: (context, state) => const AgentVisitsScreen()),
          GoRoute(path: RoutePaths.agentSettings, builder: (context, state) => const AgentSettingsScreen()),
          GoRoute(path: RoutePaths.agentBookings, builder: (context, state) => const AgentBookingsScreen()),
          GoRoute(path: RoutePaths.agentPayouts, builder: (context, state) => const AgentPayoutsScreen()),
          GoRoute(path: RoutePaths.agentRatings, builder: (context, state) => const AgentRatingsScreen()),
          GoRoute(
            path: RoutePaths.agentOfficeVisits,
            builder: (context, state) => const AgentOfficeVisitsScreen(),
          ),
          GoRoute(
            path: RoutePaths.agentRequirements,
            builder: (context, state) => const AgentRequirementsScreen(),
          ),
          GoRoute(path: RoutePaths.agentDigest, builder: (context, state) => const AgentDigestScreen()),
          GoRoute(
            path: RoutePaths.agentGoldListings,
            builder: (context, state) => const AgentGoldListingsScreen(),
          ),
          GoRoute(
            path: RoutePaths.agentSubscription,
            builder: (context, state) => const AgentSubscriptionScreen(),
          ),
          GoRoute(path: RoutePaths.agentCycle, builder: (context, state) => const AgentCycleScreen()),
          GoRoute(path: RoutePaths.agentDeals, builder: (context, state) => const AgentDealsListScreen()),
          GoRoute(path: RoutePaths.agentShopQr, builder: (context, state) => const AgentMyQrScreen()),
        ],
      ),
    ],
  );
}

/// A bottom tab: tabs cross-fade in place, only screens opened from them slide in.
GoRoute _tab(String path, Widget screen) => GoRoute(
  path: path,
  pageBuilder: (context, state) => CustomTransitionPage(
    key: state.pageKey,
    transitionDuration: const Duration(milliseconds: 260),
    child: screen,
    transitionsBuilder: (context, animation, _, child) => FadeTransition(
      opacity: CurvedAnimation(parent: animation, curve: Curves.easeOut),
      child: child,
    ),
  ),
);
