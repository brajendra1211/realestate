import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../core/network/endpoints.dart';
import '../models/deal.dart';

class AgentDealsService {
  AgentDealsService(this._dio);

  final Dio _dio;

  Future<List<Deal>> getDeals() async {
    try {
      final res = await _dio.get(Endpoints.agentDeals);
      return (res.data as List<dynamic>)
          .map((e) => Deal.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<Deal> createDeal({
    required int dealValue,
    required String otherAgentId,
    required String broadcastId,
    String? propertyTitle,
  }) async {
    try {
      final res = await _dio.post(
        Endpoints.agentDeals,
        data: {
          'dealValue': dealValue,
          'otherAgentId': otherAgentId,
          'broadcastId': broadcastId,
          'propertyTitle': ?propertyTitle,
        },
      );
      return Deal.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<Deal> advanceStage(
    String id,
    String status, {
    int? tokenAmount,
  }) async {
    try {
      final res = await _dio.patch(
        Endpoints.agentDealStage(id),
        data: {
          'status': status,
          'tokenAmount': ?tokenAmount,
        },
      );
      return Deal.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
