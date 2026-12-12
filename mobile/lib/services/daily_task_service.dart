import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';

/// One Rent customer on a partner's Daily Task list.
class DailyTask {
  DailyTask(this.json);
  final Map<String, dynamic> json;
  String get id => json['id'] as String;
  bool get accepted => json['accepted'] == true;
  String? get propertyType => json['propertyType'] as String?;
  String get where => (json['where'] as String?) ?? '';
  String? get clientName => json['clientName'] as String?;
  String? get clientPhone => json['clientPhone'] as String?;
  List<(String, String)> get rows => [for (final r in (json['rows'] as List? ?? const [])) ('${(r as List)[0]}', '${r[1]}')];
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
