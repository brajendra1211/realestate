import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../models/listing_status.dart';

/// One person on the partner's Leads & Invites board.
class Prospect {
  const Prospect({
    required this.id,
    required this.kind,
    required this.name,
    required this.phone,
    required this.status,
    required this.createdAt,
    required this.statusInfo,
    required this.invite,
  });

  final String id;
  final String kind; // CP_JOINING | RENT_OUT | SALE
  final String name;
  final String phone;
  final String status; // ACTIVE | JOINED | STOPPED
  final DateTime createdAt;

  /// How far our team has got with this person; null from a server that is not updated yet.
  final ListingStatus? statusInfo;

  /// The WhatsApp text for a person the office gave to this partner, who calls them. Null: our team contacts them.
  final String? invite;

  bool get active => status == 'ACTIVE';

  factory Prospect.fromJson(Map<String, dynamic> j) => Prospect(
        id: j['id'] as String,
        kind: j['kind'] as String,
        name: j['name'] as String,
        phone: j['phone'] as String,
        status: j['status'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
        statusInfo: ListingStatus.fromJson(j['statusInfo']),
        invite: j['invite'] as String?,
      );
}

/// The three board columns, in order.
const kProspectKinds = <(String, String, String)>[
  ('CP_JOINING', 'CP Joining', 'People who could join as Channel Partners. Our team will contact them. When they join with this number you get the referral commission.'),
  ('RENT_OUT', 'Rent Out', 'Owners who want to rent out a property. Our team will contact them.'),
  ('SALE', 'Sale', 'Owners who want to sell a property. Our team will contact them.'),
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

  /// "Mark joined": for when the person joined from another number.
  Future<void> markJoined(String id) async {
    try {
      await _dio.post('/api/agent/prospects/$id/stop');
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }
}
