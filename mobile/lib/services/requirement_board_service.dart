import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../models/client_need.dart';

/// One open requirement on the partners' board.
class BoardItem {
  BoardItem(Map<String, dynamic> json)
      : id = json['id'] as String,
        need = ClientNeed(json),
        highPriority = json['highPriority'] == true;
  final String id;
  final ClientNeed need;
  final bool highPriority;
}

/// A client this partner took from the board.
class TakenClient {
  TakenClient(Map<String, dynamic> json)
      : name = (json['clientName'] as String?) ?? 'Client',
        phone = json['clientPhone'] as String?,
        need = ClientNeed(json, at: 'takenAt');
  final String name;
  final String? phone;
  final ClientNeed need;
}

class RequirementBoardService {
  RequirementBoardService(this._dio);
  final Dio _dio;

  Future<({List<BoardItem> open, List<TakenClient> taken})> board() async {
    try {
      final res = await _dio.get('/api/agent/requirement-board');
      final data = res.data as Map;
      return (
        open: [for (final e in data['items'] as List) BoardItem(Map<String, dynamic>.from(e as Map))],
        // Missing while the server is not updated yet.
        taken: [for (final e in (data['taken'] as List?) ?? const []) TakenClient(Map<String, dynamic>.from(e as Map))],
      );
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The client then comes back in the board's `taken` list, with the number.
  Future<void> fulfil(String id) async {
    try {
      await _dio.post('/api/agent/requirement-board/$id/fulfil');
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// The customer's own requirements and whether a partner has taken them up.
  Future<List<Map<String, dynamic>>> mine() async {
    try {
      final res = await _dio.get('/api/dispatch/buy-requirement');
      return ((res.data as Map)['items'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
