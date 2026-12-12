import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';

/// One person on the partner's Leads & Invites board.
class Prospect {
  const Prospect({
    required this.id,
    required this.kind,
    required this.name,
    required this.phone,
    required this.status,
    required this.stopReason,
    required this.createdAt,
    required this.sent,
    required this.total,
    required this.nextAt,
  });

  final String id;
  final String kind; // CP_JOINING | RENT_OUT | SALE
  final String name;
  final String phone;
  final String status; // ACTIVE | JOINED | STOPPED
  final String? stopReason; // AUTO_MATCH | MANUAL
  final DateTime createdAt;
  final int sent;
  final int total;
  final DateTime? nextAt;

  bool get active => status == 'ACTIVE';

  factory Prospect.fromJson(Map<String, dynamic> j) => Prospect(
        id: j['id'] as String,
        kind: j['kind'] as String,
        name: j['name'] as String,
        phone: j['phone'] as String,
        status: j['status'] as String,
        stopReason: j['stopReason'] as String?,
        createdAt: DateTime.parse(j['createdAt'] as String).toLocal(),
        sent: (j['sent'] as num?)?.toInt() ?? 0,
        total: (j['total'] as num?)?.toInt() ?? 0,
        nextAt: j['nextAt'] == null ? null : DateTime.parse(j['nextAt'] as String).toLocal(),
      );
}

/// The three board columns, in order.
const kProspectKinds = <(String, String, String)>[
  ('CP_JOINING', 'CP Joining', 'People who could join as Channel Partners. The company sends them joining reminders until they pay the ₹1,000 joining fee. When they join you get the referral commission.'),
  ('RENT_OUT', 'Rent Out', 'Owners who want to rent out a property. The company sends them reminders until they post their property.'),
  ('SALE', 'Sale', 'Owners who want to sell a property. The company sends them reminders until they post their property.'),
];

class ProspectService {
  ProspectService(this._dio);
  final Dio _dio;

  Future<List<Prospect>> list() async {
    try {
      final res = await _dio.get('/api/agent/prospects');
      return ((res.data as Map)['prospects'] as List).map((e) => Prospect.fromJson(e as Map<String, dynamic>)).toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<void> add({required String kind, required String name, required String phone}) async {
    try {
      await _dio.post('/api/agent/prospects', data: {'kind': kind, 'name': name, 'phone': phone});
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// "Mark Joined / Stop Shoot".
  Future<void> stop(String id) async {
    try {
      await _dio.post('/api/agent/prospects/$id/stop');
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
