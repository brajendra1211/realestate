import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import '../network/api_client.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

typedef NearbyRow = ({String emoji, String category, String name, double distanceKm});

Future<List<NearbyRow>> fetchNearbyPlaces(double lat, double lng) async {
  final res = await ApiClient.instance.dio.get(
    '/api/agent/nearby-places',
    queryParameters: {'lat': lat, 'lng': lng},
    // The public map servers can be slow.
    options: Options(receiveTimeout: const Duration(seconds: 40)),
  );
  return [
    for (final p in (res.data['places'] as List<dynamic>? ?? []))
      (emoji: p['emoji'] as String? ?? '', category: p['category'] as String, name: p['name'] as String? ?? '', distanceKm: (p['distanceKm'] as num).toDouble()),
  ];
}

/// Mall, school, metro, ... near the property, found from the map. The partner does not type these:
/// the listing gets them by itself when it is saved.
class NearbyPlacesCard extends StatefulWidget {
  const NearbyPlacesCard({super.key, required this.latitude, required this.longitude, this.load = fetchNearbyPlaces});

  final double latitude;
  final double longitude;
  final Future<List<NearbyRow>> Function(double lat, double lng) load;

  @override
  State<NearbyPlacesCard> createState() => _NearbyPlacesCardState();
}

class _NearbyPlacesCardState extends State<NearbyPlacesCard> {
  late Future<List<NearbyRow>> _places = widget.load(widget.latitude, widget.longitude);

  @override
  void didUpdateWidget(NearbyPlacesCard old) {
    super.didUpdateWidget(old);
    if (old.latitude != widget.latitude || old.longitude != widget.longitude) _places = widget.load(widget.latitude, widget.longitude);
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: AppSpacing.s12),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.primaryLight,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.border),
      ),
      child: FutureBuilder<List<NearbyRow>>(
        future: _places,
        builder: (context, snap) {
          final places = snap.data ?? const <NearbyRow>[];
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Nearby places (added automatically)', style: AppTextStyles.bodyBold),
              const SizedBox(height: AppSpacing.xs),
              if (snap.connectionState != ConnectionState.done) ...[
                Text('Finding places near this location…', style: AppTextStyles.caption),
                const SizedBox(height: AppSpacing.xs),
                const LinearProgressIndicator(),
              ] else if (places.isEmpty) ...[
                Text('The map service is busy. They will be added to the listing later.', style: AppTextStyles.caption),
                TextButton(
                  onPressed: () => setState(() {
                    _places = widget.load(widget.latitude, widget.longitude);
                  }),
                  child: const Text('Try again'),
                ),
              ] else
                for (final p in places)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text('${p.emoji} ${p.category}${p.name.isEmpty ? '' : ': ${p.name}'} · ${p.distanceKm} km', style: AppTextStyles.caption),
                  ),
            ],
          );
        },
      ),
    );
  }
}
