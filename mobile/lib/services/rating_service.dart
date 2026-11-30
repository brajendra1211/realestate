import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/network/endpoints.dart';

class RatingService {
  RatingService(this._dio);

  final Dio _dio;

  Future<void> submitRating({
    required String agentCode,
    String customerPhone = '', // not needed when signed in: the server uses the account's own number
    required int stars,
    String? review,
  }) async {
    try {
      await _dio.post(
        Endpoints.rateAgent(agentCode),
        data: {
          if (customerPhone.isNotEmpty) 'customerPhone': customerPhone,
          'stars': stars,
          if (review != null && review.isNotEmpty) 'review': review,
        },
      );
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
