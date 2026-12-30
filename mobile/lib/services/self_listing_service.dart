import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../models/listing_status.dart';

class SelfListingPlan {
  const SelfListingPlan({required this.id, required this.name, required this.price, required this.note});
  final String id;
  final String name;
  final int price;
  final String note;

  factory SelfListingPlan.fromJson(Map<String, dynamic> j) =>
      SelfListingPlan(id: j['id'] as String, name: j['name'] as String, price: (j['price'] as num).toInt(), note: j['note'] as String? ?? '');
}

class SelfListing {
  const SelfListing({
    required this.id,
    required this.slug,
    required this.title,
    required this.listingType,
    required this.propertyType,
    required this.price,
    required this.listingFee,
    required this.paid,
    required this.expired,
    required this.renewable,
    required this.canPay,
    required this.status,
    required this.liveUntil,
    required this.where,
    required this.imageUrl,
    this.propertyCode,
  });

  final String id;
  final String slug;
  final String title;
  final String listingType;
  final String propertyType;
  final int price;
  final int listingFee;
  final bool paid;
  final bool expired;
  /// Ended or ending within 7 days: it can be paid again.
  final bool renewable;
  /// Money can be taken for it now (first payment or renewal).
  final bool canPay;
  final ListingStatus? status;
  final DateTime? liveUntil;
  final String where;
  final String? imageUrl;
  final String? propertyCode;

  factory SelfListing.fromJson(Map<String, dynamic> j) => SelfListing(
        id: j['id'] as String,
        slug: j['slug'] as String,
        title: j['title'] as String,
        listingType: j['listingType'] as String,
        propertyType: j['propertyType'] as String,
        price: (j['price'] as num).toInt(),
        listingFee: (j['listingFee'] as num?)?.toInt() ?? 0,
        paid: j['paid'] as bool? ?? false,
        expired: j['expired'] as bool? ?? false,
        renewable: j['renewable'] as bool? ?? false,
        canPay: j.containsKey('due') ? j['due'] != null : j['paid'] != true || j['renewable'] == true,
        status: ListingStatus.fromJson(j['statusInfo']),
        liveUntil: j['liveUntil'] == null ? null : DateTime.parse(j['liveUntil'] as String).toLocal(),
        where: [j['locality'], j['city']].whereType<String>().where((s) => s.isNotEmpty).join(', '),
        imageUrl: j['imageUrl'] as String?,
        propertyCode: j['propertyCode'] as String?,
      );
}

class SelfListingOrder {
  const SelfListingOrder({required this.orderId, required this.amountPaise, required this.keyId, required this.title});
  final String orderId;
  final int amountPaise;
  final String keyId;
  final String title;
}

class SelfListingService {
  SelfListingService(this._dio);
  final Dio _dio;

  Future<(List<SelfListing>, List<SelfListingPlan>)> load() async {
    try {
      final d = (await _dio.get('/api/agent/self-listings')).data as Map;
      return (
        (d['listings'] as List).map((e) => SelfListing.fromJson(e as Map<String, dynamic>)).toList(),
        (d['plans'] as List).map((e) => SelfListingPlan.fromJson(e as Map<String, dynamic>)).toList(),
      );
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<SelfListingOrder> order(String listingId) async {
    try {
      final d = (await _dio.post('/api/agent/self-listings/$listingId/order')).data as Map;
      return SelfListingOrder(
        orderId: d['orderId'] as String,
        amountPaise: (d['amountPaise'] as num).toInt(),
        keyId: d['keyId'] as String,
        title: d['title'] as String? ?? '',
      );
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<void> confirm(String listingId, String orderId, String paymentId, String signature) async {
    try {
      await _dio.post('/api/agent/self-listings/$listingId/confirm',
          data: {'razorpayOrderId': orderId, 'razorpayPaymentId': paymentId, 'razorpaySignature': signature});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
