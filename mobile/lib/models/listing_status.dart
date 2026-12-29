/// How a listing is doing, in the server's words: a short label, why it is so, and what to do next.
class ListingStatus {
  const ListingStatus({required this.label, required this.tone, required this.reason});

  final String label;
  final String tone; // ok | wait | bad
  final String reason;

  /// Null from a server that does not send it yet.
  static ListingStatus? fromJson(Object? json) => json is Map
      ? ListingStatus(label: '${json['label'] ?? ''}', tone: '${json['tone'] ?? ''}', reason: '${json['reason'] ?? ''}')
      : null;
}
