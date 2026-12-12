import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/payments/razorpay_checkout.dart';

/// The customer's Buy and Rent requirements.
class BuyerDispatchService {
  BuyerDispatchService(this._dio);

  final Dio _dio;

  ApiException _error(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is String) return ApiException(data['error'] as String, e.response?.statusCode);
    return ApiException.fromDioError(e);
  }

  /// What one requirement (Buy or Rent) costs, in rupees.
  Future<int> fee() async {
    try {
      final res = await _dio.get('/api/dispatch/rent-requirement');
      return ((res.data as Map)['fee'] as num).toInt();
    } on DioException catch (e) {
      throw _error(e);
    }
  }

  static String _path(bool rent) => rent ? '/api/dispatch/rent-requirement' : '/api/dispatch/buy-requirement';

  /// Opens the payment for this requirement. Null when the customer closed Razorpay without paying.
  Future<RazorpayResult?> payForRequirement(Map<String, dynamic> form, {required bool rent}) async {
    try {
      final res = await _dio.post(_path(rent), data: {...form, 'pay': true});
      final data = res.data as Map;
      final order = data['order'] as Map;
      return await openRazorpayCheckout(
        keyId: data['keyId'] as String,
        orderId: order['id'] as String,
        amountPaise: (order['amount'] as num).toInt(),
        description: rent ? 'Rent requirement' : 'Buy requirement',
      );
    } on DioException catch (e) {
      throw _error(e);
    } on String catch (message) {
      throw ApiException(message, null);
    }
  }

  /// Saves the paid requirement. Rent goes to nearby partners' Daily Task, Buy to the company's desk.
  Future<void> saveRequirement(Map<String, dynamic> form, RazorpayResult paid, {required bool rent}) async {
    try {
      await _dio.post(_path(rent), data: {
        ...form,
        'pay': true,
        'razorpayOrderId': paid.orderId,
        'razorpayPaymentId': paid.paymentId,
        'razorpaySignature': paid.signature,
      });
    } on DioException catch (e) {
      throw _error(e);
    }
  }
}
