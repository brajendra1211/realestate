import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/network/endpoints.dart';
import '../core/payments/razorpay_checkout.dart';
import '../models/dispatch_status.dart';

/// Uber-style cascade dispatch: a buyer requests the nearest available
/// agent, the backend cascades the request through widening radius batches
/// (5km → 10km → 25km), and the first agent to accept is matched.
///
/// Like `GoldListingSubmissionService`, this hits the live backend's
/// simulated (no-Razorpay) payment path — see the API parity plan.
class BuyerDispatchService {
  BuyerDispatchService(this._dio);

  final Dio _dio;

  /// A Buy requirement: no payment, saved for the company desk (it never buzzes a partner).
  Future<void> submitBuyRequirement(Map<String, dynamic> form) async {
    try {
      await _dio.post('/api/dispatch/buy-requirement', data: form);
    } on DioException catch (e) {
      final data = e.response?.data;
      if (data is Map && data['error'] is String) throw ApiException(data['error'] as String, e.response?.statusCode);
      throw ApiException.fromDioError(e);
    }
  }

  /// Returns the new dispatch request's id. Throws
  /// `ApiException('payment_unavailable')` if the backend ever responds
  /// with the real-payment (non-simulated) branch.
  Future<String> requestDispatch(
    double latitude,
    double longitude, {
    String purpose = 'RENT',
    int? bhk,
    int? budgetMin,
    int? budgetMax,
    String? budgetLabel,
    String? societyName,
    String? propertyType,
  }) async {
    try {
      final body = <String, dynamic>{
        'latitude': latitude,
        'longitude': longitude,
        'purpose': purpose,
        if (bhk != null) 'bhk': bhk,
        if (budgetMin != null) 'budgetMin': budgetMin,
        if (budgetMax != null) 'budgetMax': budgetMax,
        if (budgetLabel != null) 'budgetLabel': budgetLabel,
        if (societyName != null && societyName.isNotEmpty) 'societyName': societyName,
        if (propertyType != null) 'propertyType': propertyType,
      };
      final res = await _dio.post(Endpoints.dispatchCreate, data: body);
      final data = res.data as Map<String, dynamic>;
      final order = data['order'] as Map?;
      if (order == null) throw const ApiException('payment_unavailable', null);
      final paid = await openRazorpayCheckout(
        keyId: data['keyId'] as String,
        orderId: order['id'] as String,
        amountPaise: (order['amount'] as num).toInt(),
        description: 'Nearest partner request',
      );
      if (paid == null) throw const ApiException('Payment cancelled.', null);
      final done = await _dio.post('/api/dispatch/verify', data: {
        ...body,
        'razorpayOrderId': paid.orderId,
        'razorpayPaymentId': paid.paymentId,
        'razorpaySignature': paid.signature,
      });
      return (done.data as Map)['dispatchRequestId'] as String;
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    } on String catch (message) {
      throw ApiException(message, null);
    }
  }

  Future<DispatchStatus> getStatus(String id) async {
    try {
      final res = await _dio.get(Endpoints.dispatchDetail(id));
      return DispatchStatus.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The buyer wants another partner: the request goes back to searching and the old partner is told [reason].
  Future<void> changePartner(String id, String reason) async {
    try {
      await _dio.post(Endpoints.dispatchChangePartner(id), data: {'reason': reason});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<void> cancel(String id) async {
    try {
      await _dio.post(Endpoints.dispatchCancel(id));
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
