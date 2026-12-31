/// Path constants for go_router routes.
class RoutePaths {
  RoutePaths._();

  static const splash = '/splash';
  static const home = '/';
  static const search = '/search';
  static const listingDetail = '/listing/:slug';
  static const leaderboard = '/leaderboard';
  static const rateAgent = '/rate/:agentCode';
  static const qrScanner = '/qr-scanner';
  static const agentShop = '/shop/:agentCode';
  static const notifications = '/notifications';
  static const scanChoice = '/shop/:agentCode/start';

  static const account = '/account';
  static const activity = '/activity';

  static const buyerLogin = '/buyer/login';
  static const buyerVerify = '/buyer/verify';
  static const buyerDashboard = '/buyer/dashboard';
  static const buyerDirectVisit = '/buyer/direct-visit';
  static const buyerGoldListing = '/buyer/gold-listing';
  static const buyerPayments = '/buyer/payments';
  static const buyerDispatch = '/buyer/dispatch';

  static const support = '/support';
  static const ownerStart = '/owner/start';
  static const ownerLogin = '/owner/login';
  static const ownerStatus = '/owner/status';
  static const ownerDetails = '/owner/details/:token';

  static const investorLogin = '/investor/login';
  static const investorVerify = '/investor/verify';
  static const investorDashboard = '/investor/dashboard';
  static const investorDocuments = '/investor/documents';

  static const agentLogin = '/agent/login';
  static const agentVerify = '/agent/verify';
  static const agentForgotPassword = '/agent/forgot-password';
  static const agentRegister = '/agent/register';
  static const agentDashboard = '/agent/dashboard';
  static const agentProfile = '/agent/profile';
  static const agentListings = '/agent/listings';
  static const agentCommissions = '/agent/commissions';
  static const agentInvestors = '/agent/investors';
  static const agentDocuments = '/agent/documents';
  static const agentDispatch = '/agent/dispatch';
  static const agentAppointments = '/agent/appointments';
  static const agentBroadcast = '/agent/broadcast';
  static const agentRequirementBoard = '/agent/requirement-board';
  static const agentTasks = '/agent/tasks';
  static const agentFind = '/agent/find';
  static const buyerMyRequirements = '/buyer/my-requirements';
  static const agentVisits = '/agent/visits';
  static const agentSettings = '/agent/settings';
  static const agentPayouts = '/agent/payouts';
  static const agentBookings = '/agent/bookings';
  static const agentRatings = '/agent/ratings';
  static const agentDigest = '/agent/digest';
  static const agentOfficeVisits = '/agent/office-visits';
  static const agentRequirements = '/agent/requirements';
  static const buyerCart = '/buyer/cart';
  static const agentGoldListings = '/agent/gold-listings';
  static const agentMore = '/agent/more';
  static const agentSubscription = '/agent/subscription';
  static const agentCycle = '/agent/cycle';
  static const agentDeals = '/agent/deals';
  static const agentShopQr = '/agent/shop-qr';
  static const incomingRing = '/agent/incoming-ring';
  static const agentOwnerRequests = '/agent/owner-requests';
  static String agentRequestDetailsPath(String id, String token, String purpose, [String? type, Map<String, String> owner = const {}]) =>
      '/agent/owner-requests/$id/details?${Uri(queryParameters: {'token': token, 'purpose': purpose, if (type != null) 'type': type, ...owner}).query}';
  static const agentBuyerLeads = '/agent/buyer-leads';
  static const agentBrochures = '/agent/brochures';
  static const agentProspects = '/agent/prospects';
  static const agentSelfListings = '/agent/self-listings';

  static String ownerDetailsPath(String token) => '/owner/details/$token';
  /// [shop] is the code of the partner whose QR led here: paying on the property then goes through that partner.
  static String listingDetailPath(String slug, {String? shop}) => '/listing/$slug${shop == null ? '' : '?shop=${Uri.encodeQueryComponent(shop)}'}';
  static String rateAgentPath(String agentCode) => '/rate/$agentCode';
  /// [choice] is what the person picked after the scan: 'buy' or 'rent'.
  static String agentShopPath(String agentCode, [String? choice]) => '/shop/$agentCode${choice == null ? '' : '?for=$choice'}';
  static String shopPayPath(String agentCode, [String? choice]) =>
      '$qrScanner?code=${Uri.encodeQueryComponent(agentCode)}${choice == null ? '' : '&for=$choice'}';
  static String scanChoicePath(String agentCode, String shop) => '/shop/$agentCode/start?shop=${Uri.encodeQueryComponent(shop)}';
}
