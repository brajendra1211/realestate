import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../models/client_need.dart';

/// One Rent customer on a partner's Daily Task list.
class DailyTask {
  DailyTask(this.json);
  final Map<String, dynamic> json;
  String get id => json['id'] as String;
  bool get accepted => json['accepted'] == true;
  late final ClientNeed need = ClientNeed(json);
  String? get clientName => json['clientName'] as String?;
  String? get clientPhone => json['clientPhone'] as String?;
}

class DailyTaskService {
  DailyTaskService(this._dio);
  final Dio _dio;

  Future<List<DailyTask>> items() async {
    try {
      final res = await _dio.get('/api/agent/tasks');
      return ((res.data as Map)['items'] as List).map((e) => DailyTask(Map<String, dynamic>.from(e as Map))).toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<void> accept(String id) async {
    try {
      await _dio.post('/api/agent/tasks', data: {'id': id});
    } on DioException catch (e) {
      final data = e.response?.data;
      if (data is Map && data['error'] is String) throw ApiException(data['error'] as String, e.response?.statusCode);
      throw ApiException.fromDioError(e);
    }
  }
}
