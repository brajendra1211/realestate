import '../core/payments/razorpay_checkout.dart';
import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/network/endpoints.dart';
import '../models/listing_detail.dart';
import '../models/public_listing.dart';
import 'agent_shop_service.dart';

class PublicListingsService {
  PublicListingsService(this._dio);

  final Dio _dio;

  static final Map<String, List<PublicListingSummary>> _seen = {};
  static String _key(String? city, String? listingType, [bool hot = false]) => '${hot ? 'hot' : 'all'}|${city ?? ''}|${listingType ?? ''}';

  /// The last answer to the same question, so a screen that is opened again shows its homes at once
  /// while the fresh ones load.
  static List<PublicListingSummary>? lastSeen({String? city, String? listingType, bool hot = false}) => _seen[_key(city, listingType, hot)];

  // `verifiedOnly`/`sinceDays` are NOT backend query params — the real
  // GET /api/listings only accepts city/listingType. "Verified agents" and
  // "New this week" filtering happens client-side instead (see
  // home_screen.dart), using the real `agentVerified`/`createdAt` fields
  // already present on every listing this returns.
  Future<List<PublicListingSummary>> getListings({
    String? city,
    String? listingType,
  }) async {
    try {
      final res = await _dio.get(
        Endpoints.listings,
        queryParameters: {
          if (city?.isNotEmpty ?? false) 'city': city,
          'listingType': ?listingType,
        },
      );
      final data = res.data as List<dynamic>;
      return _seen[_key(city, listingType)] = data
          .map((e) => PublicListingSummary.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Urgent (≤ 30 days left on the owner agreement) listings, sorted by
  /// soonest expiry — reuses [PublicListingSummary] since the raw
  /// `AgentListing` shape this returns is a superset of what `/api/listings`
  /// already gives us (see `home_screen.dart`'s `computeAgreementUrgency`,
  /// which already renders the same Hot Deal/Priority ribbon from
  /// `agreementExpiryDate`).
  Future<List<PublicListingSummary>> getHotDeals({
    String? city,
    String? listingType,
  }) async {
    try {
      final res = await _dio.get(
        Endpoints.listingsHotDeals,
        queryParameters: {
          if (city?.isNotEmpty ?? false) 'city': city,
          'listingType': ?listingType,
        },
      );
      final data = res.data as List<dynamic>;
      return _seen[_key(city, listingType, true)] = data
          .map((e) => PublicListingSummary.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<ListingDetail> getListingDetail(String slug) async {
    try {
      final res = await _dio.get(Endpoints.listingDetail(slug));
      return ListingDetail.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The buyer books the property themselves: creates the booking and returns it (token + amount).
  /// The partner gets their share of the token money once it is paid.
  Future<SelfBooking> bookListing(String listingId) async {
    try {
      final res = await _dio.post('/api/bookings/self', data: {'listingId': listingId});
      final m = res.data as Map;
      return SelfBooking(token: m['token'] as String, amount: (m['amount'] as num).toInt(), url: m['url'] as String);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// A meeting with the property's partner; it shows in the partner's Appointments.
  /// Choosing another time for the same property moves it.
  Future<void> scheduleMeeting(String listingId, DateTime at) async {
    try {
      await _dio.post('/api/buyer/appointments', data: {'listingId': listingId, 'scheduledAt': at.toUtc().toIso8601String()});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Razorpay order for a booking: the key, order id and amount (paise).
  Future<({String keyId, String orderId, int amountPaise})> bookingOrder(String token) async {
    try {
      final res = await _dio.post('/api/bookings/$token/order');
      final m = res.data as Map;
      final o = m['order'] as Map;
      return (keyId: m['keyId'] as String, orderId: o['id'] as String, amountPaise: (o['amount'] as num).toInt());
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Tells the server the payment is done: it checks the signature, marks the property Booked and credits the partner.
  Future<void> verifyBooking(String token, {required String orderId, required String paymentId, required String signature}) async {
    try {
      await _dio.post('/api/bookings/$token/verify', data: {'razorpayOrderId': orderId, 'razorpayPaymentId': paymentId, 'razorpaySignature': signature});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The buyer's alternate number and email, shown to the partner. Both optional.
  Future<void> saveBookingDetails(String token, {String? altPhone, String? email}) async {
    try {
      await _dio.post('/api/bookings/$token/details', data: {'altPhone': altPhone, 'email': email});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// A buyer pays once and every listing opens; a partner pays for this one property of another partner. The server
  /// decides which from who is signed in. Already open: nothing is charged. With [shopCode] (the buyer came from that
  /// partner's QR code) the same payment goes through that partner's shop, who is then the buyer's partner.
  Future<void> unlockListing(String slug, {String? shopCode}) async {
    try {
      if (shopCode != null) {
        final shop = AgentShopService(_dio);
        final res = await shop.createUnlockOrder(shopCode);
        if (res['alreadyUnlocked'] == true) return;
        final order = res['order'] as Map;
        final paid = await openRazorpayCheckout(
          keyId: res['keyId'] as String,
          orderId: order['id'] as String,
          amountPaise: (order['amount'] as num).toInt(),
          description: 'Unlock property details',
        );
        if (paid == null) throw const ApiException('Payment cancelled.', null);
        await shop.verifyUnlock(shopCode, orderId: paid.orderId, paymentId: paid.paymentId, signature: paid.signature);
        return;
      }
      final res = await _dio.post(
        Endpoints.listingUnlock(slug),
        data: <String, dynamic>{},
        options: Options(validateStatus: (s) => s != null && s < 500),
      );
      final data = res.data is Map ? res.data as Map : const {};
      if (res.statusCode == 402) {
        // Real payment: open Razorpay, then confirm with the signed payment.
        final order = data['order'] as Map;
        final paid = await openRazorpayCheckout(
          keyId: data['keyId'] as String,
          orderId: order['id'] as String,
          amountPaise: (order['amount'] as num).toInt(),
          description: 'Unlock property details',
        );
        if (paid == null) throw const ApiException('Payment cancelled.', null);
        await _dio.post(Endpoints.listingUnlock(slug), data: {
          'razorpayOrderId': paid.orderId,
          'razorpayPaymentId': paid.paymentId,
          'razorpaySignature': paid.signature,
        });
        return;
      }
      if (res.statusCode != null && res.statusCode! >= 400) {
        throw ApiException(data['error']?.toString() ?? 'unknown_error', res.statusCode);
      }
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    } on String catch (message) {
      throw ApiException(message, null);
    }
  }

  /// The buyer wants another channel partner. Afterwards the Buzzer can be rung again on any property.
  Future<void> changePartner(String reason) async {
    try {
      await _dio.post(Endpoints.buyerChangePartner, data: {'reason': reason});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The Buzzer button under a property (buyer) or the owner's own property: rings the listing partner first,
  /// then partners within 5 / 10 / 15 km and finally everyone, one step a minute. Throws a readable message on failure.
  Future<BuzzState> buzz(String slug) async {
    try {
      final res = await _dio.post(Endpoints.listingBuzz(slug));
      final b = (res.data as Map)['buzz'];
      return b is Map
          ? BuzzState.fromJson(Map<String, dynamic>.from(b))
          : const BuzzState(ringing: true, stage: 'the listing partner', rebuzzInSeconds: 60, acceptedBy: []);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}

class SelfBooking {
  const SelfBooking({required this.token, required this.amount, required this.url});
  final String token;
  final int amount;
  final String url;
}
