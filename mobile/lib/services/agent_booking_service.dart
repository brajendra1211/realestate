import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';

class AgentBooking {
  AgentBooking(Map<String, dynamic> j)
      : title = j['title'] as String? ?? '',
        buyerName = j['buyerName'] as String? ?? '',
        buyerPhone = j['buyerPhone'] as String? ?? '',
        amount = (j['amount'] as num?)?.toInt() ?? 0,
        status = j['status'] as String? ?? 'PENDING',
        statusReason = j['statusReason'] as String?,
        selfBooked = j['selfBooked'] as bool? ?? false,
        agentShare = (j['agentShare'] as num?)?.toInt() ?? 0,
        propertyAddress = j['propertyAddress'] as String? ?? '',
        propertyMapUrl = j['propertyMapUrl'] as String?,
        buyerCity = j['buyerCity'] as String?,
        buyerEmail = j['buyerEmail'] as String?,
        buyerAltPhone = j['buyerAltPhone'] as String?,
        visitPreference = j['visitPreference'] as String?,
        buyerMapUrl = j['buyerMapUrl'] as String?,
        bookingUrl = j['bookingUrl'] as String?,
        when = DateTime.tryParse((j['paidAt'] ?? j['createdAt'] ?? '') as String);

  final String title;
  final String buyerName;
  final String buyerPhone;
  final int amount;
  final String status; // PENDING | PAID | CANCELLED | REFUNDED
  final String? statusReason;
  final DateTime? when;
  final bool selfBooked;
  final int agentShare;
  final String propertyAddress;
  final String? propertyMapUrl;
  final String? buyerCity;
  final String? buyerEmail;
  final String? buyerAltPhone;
  final String? visitPreference;
  final String? buyerMapUrl;
  final String? bookingUrl;
}

class BookingLink {
  BookingLink(Map<String, dynamic> j)
      : url = j['url'] as String,
        amount = (j['amount'] as num).toInt(),
        whatsappSent = j['whatsappSent'] as bool? ?? false,
        qr = j['qr'] as String?;

  final String url;
  final int amount;
  final bool whatsappSent;
  final String? qr; // data:image/png;base64,...
}

/// Token-money bookings made through this partner: history and "book this property for a buyer".
class AgentBookingService {
  AgentBookingService(this._dio);
  final Dio _dio;

  Future<List<AgentBooking>> history() async {
    try {
      final res = await _dio.get('/api/agent/bookings');
      return ((res.data as Map)['bookings'] as List<dynamic>).map((e) => AgentBooking(Map<String, dynamic>.from(e as Map))).toList();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  Future<BookingLink> create({required String listingId, required String buyerName, required String buyerPhone}) async {
    try {
      final res = await _dio.post('/api/agent/bookings', data: {'agentListingId': listingId, 'buyerName': buyerName, 'buyerPhone': buyerPhone});
      return BookingLink(Map<String, dynamic>.from(res.data as Map));
    } on DioException catch (e) {
      final data = e.response?.data;
      if (data is Map && data['error'] is String) throw Exception(data['error']);
      throw ApiException.fromDioError(e);
    }
  }
}
