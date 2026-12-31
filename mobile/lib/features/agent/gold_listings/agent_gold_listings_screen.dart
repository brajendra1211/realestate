import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../models/gold_listing.dart';
import '../../../services/agent_gold_listings_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/property_code.dart';

class AgentGoldListingsScreen extends StatefulWidget {
  const AgentGoldListingsScreen({super.key});

  @override
  State<AgentGoldListingsScreen> createState() => _AgentGoldListingsScreenState();
}

class _AgentGoldListingsScreenState extends State<AgentGoldListingsScreen> {
  late final AgentGoldListingsService _service;
  late Future<List<GoldListing>> _future;

  @override
  void initState() {
    super.initState();
    _service = AgentGoldListingsService(ApiClient.instance.dio);
    _future = _service.getGoldListings();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: const Text('Gold Feed')),
      body: RefreshIndicator(
        onRefresh: () async => setState(() { _future = _service.getGoldListings(); }),
        child: FutureBuilder<List<GoldListing>>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const BrandLoader();
            }
            if (snapshot.hasError) {
              final message = snapshot.error is ApiException
                  ? errorMessageFor(snapshot.error as ApiException)
                  : 'Something went wrong.';
              return ErrorView(
                message: message,
                onRetry: () => setState(() { _future = _service.getGoldListings(); }),
              );
            }
            final listings = snapshot.data ?? [];
            if (listings.isEmpty) {
              return const EmptyState(
                message: 'No nearby Gold self-listings right now. '
                    '(Requires your shop location to be set.)',
                icon: Icons.star_border,
              );
            }
            return ListView.builder(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              itemCount: listings.length,
              itemBuilder: (context, index) {
                final listing = listings[index];
                return InfoCard(
                  leading: ClipRRect(
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    child: SizedBox(
                      width: 72,
                      height: 72,
                      child: listing.coverImageUrl.isNotEmpty
                          ? CachedNetworkImage(
                              imageUrl: resolveMediaUrl(listing.coverImageUrl),
                              fit: BoxFit.cover,
                              errorWidget: (context, url, error) =>
                                  Container(color: AppColors.primaryLight),
                            )
                          : Container(color: AppColors.primaryLight),
                    ),
                  ),
                  title: listing.title,
                  facts: [
                    (Icons.payments_outlined, Formatters.price(listing.price)),
                    (Icons.location_on_outlined, '${listing.distanceKm.toStringAsFixed(1)} km away'),
                  ],
                  body: listing.propertyCode == null ? null : PropertyCode(listing.propertyCode!),
                );
              },
            );
          },
        ),
      ),
    );
  }
}
