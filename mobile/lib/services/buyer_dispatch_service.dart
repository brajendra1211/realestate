import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/payments/razorpay_checkout.dart';

/// The customer's Buy and Rent requirements.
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

  ApiException _error(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is String) return ApiException(data['error'] as String, e.response?.statusCode);
    return ApiException.fromDioError(e);
  }

  /// What one Rent requirement costs, in rupees.
  Future<int> rentFee() async {
    try {
      final res = await _dio.get('/api/dispatch/rent-requirement');
      return ((res.data as Map)['fee'] as num).toInt();
    } on DioException catch (e) {
      throw _error(e);
    }
  }

  /// Opens the payment for this requirement. Null when the customer closed Razorpay without paying.
  Future<RazorpayResult?> payForRentRequirement(Map<String, dynamic> form) async {
    try {
      final res = await _dio.post('/api/dispatch/rent-requirement', data: form);
      final data = res.data as Map;
      final order = data['order'] as Map;
      return await openRazorpayCheckout(
        keyId: data['keyId'] as String,
        orderId: order['id'] as String,
        amountPaise: (order['amount'] as num).toInt(),
        description: 'Rent requirement',
      );
    } on DioException catch (e) {
      throw _error(e);
    } on String catch (message) {
      throw ApiException(message, null);
    }
  }

  /// Saves the paid requirement; nearby partners then see it under Daily Task.
  Future<void> saveRentRequirement(Map<String, dynamic> form, RazorpayResult paid) async {
    try {
      await _dio.post('/api/dispatch/rent-requirement', data: {
        ...form,
        'razorpayOrderId': paid.orderId,
        'razorpayPaymentId': paid.paymentId,
        'razorpaySignature': paid.signature,
      });
    } on DioException catch (e) {
      throw _error(e);
    }
  }
}
