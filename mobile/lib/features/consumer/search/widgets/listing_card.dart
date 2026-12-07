import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/agreement_urgency.dart';
import '../../../../core/utils/enum_labels.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/media.dart';
import '../../../../core/widgets/status_badge.dart';
import '../../../../models/public_listing.dart';

/// Height of a card in the 2-column Search grid: the 16:10 photo scales with the column width and the text
/// block with the user's system text size, so nothing clips on small phones, tablets or large text.
double listingGridExtent(BuildContext context) {
  final width = MediaQuery.sizeOf(context).width;
  final cardWidth = (width - 2 * AppSpacing.screenH - AppSpacing.sm) / 2;
  final textScale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6);
  final photo = cardWidth * 10 / 16;
  return photo + 2 * AppSpacing.sm + 160 * textScale;
}

/// Property card: 16:10 image with the listing-type badge (top-left) and an optional
/// favourite heart (top-right), then price, title, location and a beds / baths / area row.
class ListingCard extends StatefulWidget {
  const ListingCard({
    super.key,
    required this.listing,
    this.onTap,
    this.isFavorite = false,
    this.onFavorite,
    this.showPricePerSqft = false,
    this.showVerified = false,
  });

  final PublicListingSummary listing;
  final VoidCallback? onTap;

  /// The heart is only drawn when [onFavorite] is provided.
  final bool isFavorite;
  final VoidCallback? onFavorite;

  /// Home-feed extras: ₹/sqft next to the price (sale only) and the verified-partner line.
  final bool showPricePerSqft;
  final bool showVerified;

  @override
  State<ListingCard> createState() => _ListingCardState();
}

class _ListingCardState extends State<ListingCard> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final listing = widget.listing;
    final onFavorite = widget.onFavorite;
    final isFavorite = widget.isFavorite;
    final isRent = listing.listingType == 'RENT';
    final urgency = computeAgreementUrgency(listing.agreementExpiryDate);
    final radius = BorderRadius.circular(AppRadius.xl);

    // The card sinks a little while pressed; the photo runs edge to edge.
    return AnimatedScale(
      scale: _pressed ? 0.97 : 1,
      duration: const Duration(milliseconds: 120),
      curve: Curves.easeOut,
      child: DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: radius,
        border: Border.all(color: AppColors.border),
        boxShadow: AppColors.cardShadow,
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: widget.onTap,
          onHighlightChanged: (v) => setState(() { _pressed = v; }),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Stack(
                    children: [
                      AspectRatio(
                        aspectRatio: 16 / 10,
                        child: listing.coverImageUrl.isNotEmpty
                            ? CachedNetworkImage(
                                imageUrl: resolveMediaUrl(
                                  listing.coverImageUrl,
                                ),
                                fit: BoxFit.cover,
                                width: double.infinity,
                                placeholder: (context, url) =>
                                    Container(color: AppColors.primaryLight),
                                errorWidget: (context, url, error) =>
                                    const _NoPhoto(),
                              )
                            : const _NoPhoto(),
                      ),
                      Positioned(
                        top: AppSpacing.sm,
                        left: AppSpacing.sm,
                        child: StatusBadge(
                          label: EnumLabels.listingType(listing.listingType),
                          kind: isRent ? BadgeKind.rent : BadgeKind.sale,
                        ),
                      ),
                      if (onFavorite != null)
                        Positioned(
                          top: AppSpacing.sm,
                          right: AppSpacing.sm,
                          child: Material(
                            color: AppColors.surface,
                            shape: const CircleBorder(),
                            elevation: 1,
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: onFavorite,
                              child: Padding(
                                padding: const EdgeInsets.all(7),
                                child: Icon(
                                  isFavorite
                                      ? Icons.favorite
                                      : Icons.favorite_border,
                                  size: 20,
                                  color: isFavorite
                                      ? AppColors.error
                                      : AppColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                        )
                      else if (urgency != null)
                        Positioned(
                          top: AppSpacing.sm,
                          right: AppSpacing.sm,
                          child: _UrgencyTag(
                            hot: urgency.tier == AgreementTier.hotDeal,
                          ),
                        ),
                      if (listing.isBooked)
                        const Positioned(
                          bottom: AppSpacing.sm,
                          left: AppSpacing.sm,
                          child: StatusBadge(label: 'Booked', kind: BadgeKind.danger),
                        ),
                    ],
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.s12,
                  AppSpacing.s12,
                  AppSpacing.s12,
                  AppSpacing.s12,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Flexible(
                          // Shrinks the price to fit narrow cards instead of overflowing.
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              Formatters.price(listing.price, perMonth: isRent),
                              style: AppTextStyles.price,
                            ),
                          ),
                        ),
                        if (widget.showPricePerSqft &&
                            !isRent &&
                            listing.areaSqft != null &&
                            listing.areaSqft! > 0) ...[
                          const SizedBox(width: AppSpacing.sm),
                          Flexible(
                            child: Text(
                              '· ₹${(listing.price / listing.areaSqft!).round()}/sqft',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTextStyles.caption,
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      listing.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.h3,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Row(
                      children: [
                        const Icon(
                          Icons.place_outlined,
                          size: 16,
                          color: AppColors.textMuted,
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: Text(
                            listing.locationLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTextStyles.caption,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.s12),
                    Wrap(
                      spacing: AppSpacing.md,
                      runSpacing: 4,
                      children: [
                        if (listing.bedrooms != null)
                          _Spec(
                            icon: Icons.bed_outlined,
                            label: '${listing.bedrooms}',
                          ),
                        if (listing.bathrooms != null)
                          _Spec(
                            icon: Icons.bathtub_outlined,
                            label: '${listing.bathrooms}',
                          ),
                        if (listing.areaSqft != null)
                          _Spec(
                            icon: Icons.square_foot,
                            label: '${listing.areaSqft} sqft',
                          ),
                      ],
                    ),
                    if (widget.showVerified && listing.agentVerified) ...[
                      const SizedBox(height: AppSpacing.s12),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.verified,
                            size: 16,
                            color: AppColors.primary,
                          ),
                          const SizedBox(width: AppSpacing.xs),
                          Flexible(
                            child: Text(
                              'Listed by verified channel partner',
                              style: AppTextStyles.small.copyWith(
                                color: AppColors.primaryDark,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      ),
    );
  }
}

class _NoPhoto extends StatelessWidget {
  const _NoPhoto();

  @override
  Widget build(BuildContext context) => Container(
    color: AppColors.primaryLight,
    alignment: Alignment.center,
    child: const Icon(Icons.home_outlined, color: AppColors.primary, size: 36),
  );
}

class _UrgencyTag extends StatelessWidget {
  const _UrgencyTag({required this.hot});
  final bool hot;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xs,
      ),
      decoration: BoxDecoration(
        color: hot ? AppColors.error : AppColors.warning,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            hot ? Icons.local_offer_outlined : Icons.bolt_rounded,
            size: 16,
            color: hot ? AppColors.surface : AppColors.textPrimary,
          ),
          const SizedBox(width: 3),
          Text(
            hot ? 'Hot Deal' : 'Priority',
            style: AppTextStyles.small.copyWith(
              fontWeight: FontWeight.w700,
              color: hot ? AppColors.surface : AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _Spec extends StatelessWidget {
  const _Spec({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 20, color: AppColors.primary),
        const SizedBox(width: AppSpacing.xs),
        Text(
          label,
          style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
        ),
      ],
    );
  }
}
