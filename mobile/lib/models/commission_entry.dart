import 'agent_payment_history.dart';

/// Matches `GET /api/agent/commissions`'s `{ entries[], totals }` response.
class CommissionsData {
  const CommissionsData({required this.entries, required this.totals});

  final List<CommissionEntry> entries;
  final Map<String, int> totals;

  int get grandTotal => totals.values.fold(0, (sum, v) => sum + v);

  factory CommissionsData.fromJson(Map<String, dynamic> json) {
    final totalsJson = json['totals'] as Map<String, dynamic>? ?? {};
    return CommissionsData(
      entries: (json['entries'] as List<dynamic>? ?? [])
          .map((e) => CommissionEntry.fromJson(e as Map<String, dynamic>))
          .toList(),
      totals: totalsJson.map((key, value) => MapEntry(key, (value as num).toInt())),
    );
  }
}
