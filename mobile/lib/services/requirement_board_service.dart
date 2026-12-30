import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';

/// One open requirement on the partners' board.
class BoardItem {
  BoardItem(this.json);
  final Map<String, dynamic> json;
  String get id => json['id'] as String;
  String get city => (json['city'] as String?) ?? '';
  String get locality => (json['locality'] as String?) ?? '';
  String get society => (json['society'] as String?) ?? '';
  String? get propertyType => json['propertyType'] as String?;
  int? get bhk => (json['bhk'] as num?)?.toInt();
  String get budget => (json['budget'] as String?) ?? '';
  String get size => (json['size'] as String?) ?? '';
  String get notes => (json['notes'] as String?) ?? '';
  bool get highPriority => json['highPriority'] == true;
  bool get byCompany => json['source'] == 'COMPANY';
  double? get distanceKm => (json['distanceKm'] as num?)?.toDouble();
  String get buyingFor => (json['buyingFor'] as String?) ?? '';
  String get timeline => (json['timeline'] as String?) ?? '';
  String get loan => (json['loan'] as String?) ?? '';
  String get furnishing => (json['furnishing'] as String?) ?? '';
  String get parking => (json['parking'] as String?) ?? '';

  /// Label / value pairs for the card (empty answers left out).
  List<(String, String)> get rows {
    const buying = {'SELF_USE': 'Self use', 'INVESTMENT': 'Investment'};
    const when = {'IMMEDIATE': 'Immediately', '1_MONTH': 'Within 1 month', '3_MONTHS': '1 to 3 months', '6_MONTHS': '3 to 6 months', 'EXPLORING': 'Just exploring'};
    const yes = {'YES': 'Yes', 'NO': 'No'};
    const furn = {'ANY': 'Any', 'FURNISHED': 'Furnished', 'SEMI_FURNISHED': 'Semi-furnished', 'UNFURNISHED': 'Unfurnished'};
    final all = <(String, String)>[
      ('Budget', budget),
      ('Size', size),
      ('Buying for', buying[buyingFor] ?? ''),
      ('Wants to buy', when[timeline] ?? ''),
      ('Home loan', yes[loan] ?? ''),
      ('Furnishing', furn[furnishing] ?? ''),
      ('Parking', parking == 'YES' ? 'Needed' : (parking == 'NO' ? 'Not needed' : '')),
      ('Other needs', notes),
    ];
    return all.where((e) => e.$2.isNotEmpty).toList();
  }
}

/// A client this partner took from the board.
class TakenClient {
  TakenClient(Map<String, dynamic> json)
      : name = (json['clientName'] as String?) ?? 'Client',
        phone = json['clientPhone'] as String?,
        about = [
          if (json['bhk'] != null) '${json['bhk']} BHK',
          if (json['propertyType'] != null) '${json['propertyType']}'.replaceAll('_', ' '),
          json['where'],
          json['budget'],
        ].where((e) => e != null && '$e'.isNotEmpty).join(' · ');
  final String name;
  final String? phone;
  final String about;
}

class FulfilResult {
  FulfilResult({required this.clientName, this.clientPhone});
  final String clientName;
  final String? clientPhone;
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

  Future<FulfilResult> fulfil(String id) async {
    try {
      final res = await _dio.post('/api/agent/requirement-board/$id/fulfil');
      final d = res.data as Map;
      return FulfilResult(clientName: (d['clientName'] as String?) ?? 'Client', clientPhone: d['clientPhone'] as String?);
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
