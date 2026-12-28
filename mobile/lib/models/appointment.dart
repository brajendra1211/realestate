/// Matches a `VisitAppointment` as returned by `GET /api/agent/appointments`.
class Appointment {
  const Appointment({
    required this.id,
    required this.bookingCode,
    this.buyerName,
    this.buyerPhone,
    this.masterId,
    this.area,
    required this.scheduledAt,
    required this.status,
    this.statusReason,
  });

  final String id;
  final String bookingCode;
  final String? buyerName;
  final String? buyerPhone;
  final String? masterId;
  final String? area;
  final DateTime scheduledAt;
  final String status; // SCHEDULED | COMPLETED | NO_SHOW | CANCELLED

  /// Why it is in this state and what to do next, written by the server.
  final String? statusReason;

  factory Appointment.fromJson(Map<String, dynamic> json) {
    final buyer = json['buyer'] as Map<String, dynamic>?;
    final masterProperty = json['masterProperty'] as Map<String, dynamic>?;
    return Appointment(
      id: json['id'] as String,
      bookingCode: json['bookingCode'] as String? ?? '',
      buyerName: buyer?['name'] as String?,
      buyerPhone: buyer?['phone'] as String?,
      masterId: masterProperty?['masterId'] as String?,
      area: [masterProperty?['locality'], masterProperty?['city']].whereType<String>().join(', '),
      scheduledAt: DateTime.parse(json['scheduledAt'] as String),
      status: json['status'] as String? ?? 'SCHEDULED',
      statusReason: json['statusReason'] as String?,
    );
  }
}
