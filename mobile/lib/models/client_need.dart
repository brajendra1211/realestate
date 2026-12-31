/// What a client asked for, as the server words it.
class ClientNeed {
  ClientNeed(Map<String, dynamic> json, {String at = 'createdAt'})
      : title = (json['title'] as String?) ?? 'Property requirement',
        where = (json['where'] as String?) ?? '',
        rows = [for (final r in (json['rows'] as List? ?? const [])) ('${(r as List)[0]}', '${r[1]}')],
        at = DateTime.tryParse('${json[at]}'),
        distanceKm = (json['distanceKm'] as num?)?.toDouble();

  final String title;
  final String where;
  final List<(String, String)> rows;
  final DateTime? at;
  final double? distanceKm;
}
