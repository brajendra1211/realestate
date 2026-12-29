import 'package:dio/dio.dart';

import '../core/network/endpoints.dart';

/// One line of the address list shown while typing.
class PlaceSuggestion {
  const PlaceSuggestion({required this.id, required this.main, required this.secondary});

  final String id;
  final String main;
  final String secondary;

  factory PlaceSuggestion.fromJson(Map<String, dynamic> json) => PlaceSuggestion(
        id: json['id'] as String,
        main: json['main'] as String,
        secondary: json['secondary'] as String? ?? '',
      );
}

/// The details of the chosen line.
class Place {
  const Place({required this.city, required this.area, required this.pincode, required this.point, this.cityId});

  final String city;

  /// The id of our own city with this name, for forms that pick the city from a list. Null when we do not have it.
  final String? cityId;
  final String area;
  final String pincode;

  /// "lat,lng", sent to the server as `placePoint`.
  final String point;

  factory Place.fromJson(Map<String, dynamic> json) => Place(
        city: json['city'] as String? ?? '',
        cityId: json['cityId'] as String?,
        area: json['area'] as String? ?? '',
        pincode: json['pincode'] as String? ?? '',
        point: '${json['latitude']},${json['longitude']}',
      );
}

/// Address suggestions (Google, through our own server). They are only a help: on any problem there are none, and the
/// box works as plain text.
class PlacesService {
  PlacesService(this._dio);

  final Dio _dio;

  Future<List<PlaceSuggestion>> suggest(String text, {String city = ''}) async {
    try {
      final res = await _dio.get(Endpoints.places, queryParameters: {'q': text, 'city': city});
      return [for (final e in res.data as List<dynamic>) PlaceSuggestion.fromJson(e as Map<String, dynamic>)];
    } on DioException {
      return const [];
    }
  }

  Future<Place?> find(String id) async {
    try {
      final res = await _dio.get(Endpoints.places, queryParameters: {'id': id});
      return res.data is Map<String, dynamic> ? Place.fromJson(res.data as Map<String, dynamic>) : null;
    } on DioException {
      return null;
    }
  }
}
