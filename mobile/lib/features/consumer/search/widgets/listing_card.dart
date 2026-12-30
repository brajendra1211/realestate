import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/agreement_urgency.dart';
import '../../../../core/utils/enum_labels.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/utils/media.dart';
import '../../../../core/widgets/entrance.dart';
import '../../../../core/widgets/pressable.dart';
import '../../../../core/widgets/property_code.dart';
import '../../../../core/widgets/status_badge.dart';
import '../../../../models/public_listing.dart';

/// The photo that flies from a card into the listing page.
typedef ListingPhoto = ({String tag, String url});

const double _photoRatio = 16 / 10;

/// Height of a card of this width, for side-scrolling rows and grids. The photo follows the width and the text
/// block the user's system text size, so nothing clips on small phones, tablets or large text.
double listingCardExtent(BuildContext context, double width) =>
    (width - 2 * AppSpacing.sm) / _photoRatio +
    AppSpacing.sm +
    42 +
    86 * MediaQuery.textScalerOf(context).scale(1) +
    AppSpacing.sm +
    PropertyCode.heightOf(context);

/// Property card: the photo with its badges, then price, title, place, a beds / baths / area line and the code.
class ListingCard extends StatelessWidget {
  const ListingCard({super.key, required this.listing, required this.photoTag, this.onTap, this.isFavorite = false, this.onFavorite});

  final PublicListingSummary listing;

  /// Unique on its screen; the listing page is opened with the same tag so the photo flies there.
  final String photoTag;
  final VoidCallback? onTap;

  /// The heart is only drawn when [onFavorite] is provided.
  final bool isFavorite;
  final VoidCallback? onFavorite;

  @override
  Widget build(BuildContext context) {
    final isRent = listing.listingType == 'RENT';
    final urgency = computeAgreementUrgency(listing.agreementExpiryDate);
    final radius = BorderRadius.circular(AppRadius.xl);
    final perSqft = !isRent && (listing.areaSqft ?? 0) > 0 ? (listing.price / listing.areaSqft!).round() : null;

    return Entrance(
      child: Pressable(
        enabled: onTap != null,
        child: DecoratedBox(
          decoration: BoxDecoration(color: AppColors.surface, borderRadius: radius, boxShadow: AppColors.cardShadow),
          child: Material(
            color: Colors.transparent,
            borderRadius: radius,
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onTap,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(AppSpacing.sm, AppSpacing.sm, AppSpacing.sm, 0),
                    child: AspectRatio(aspectRatio: _photoRatio, child: _photo(isRent, urgency)),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.s12, AppSpacing.md, AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _oneLine([
                          Text(Formatters.price(listing.price, perMonth: isRent), style: AppTextStyles.price),
                          if (perSqft != null) ...[
                            const SizedBox(width: AppSpacing.sm),
                            Text('${Formatters.price(perSqft)}/sqft', style: AppTextStyles.small),
                          ],
                        ]),
                        const SizedBox(height: 2),
                        Text(listing.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppTextStyles.h3),
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            const Icon(Icons.place_outlined, size: 16, color: AppColors.primary),
                            const SizedBox(width: AppSpacing.xs),
                            Expanded(
                              child: Text(listing.locationLabel, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppTextStyles.caption),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        _oneLine([
                          if (listing.bedrooms != null) _Spec(Icons.bed_outlined, '${listing.bedrooms} BHK'),
                          if (listing.bathrooms != null) _Spec(Icons.bathtub_outlined, '${listing.bathrooms} bath'),
                          if (listing.areaSqft != null) _Spec(Icons.square_foot, '${listing.areaSqft} sqft'),
                          if (listing.bedrooms == null) _Spec(Icons.home_work_outlined, EnumLabels.propertyType(listing.propertyType)),
                        ]),
                        if (listing.propertyCode case final code?) ...[const SizedBox(height: AppSpacing.sm), PropertyCode(code)],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _photo(bool isRent, AgreementUrgency? urgency) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Hero(tag: photoTag, child: ListingPhotoBox(url: listing.coverImageUrl)),
        Positioned(
          top: AppSpacing.sm,
          left: AppSpacing.sm,
          right: onFavorite == null ? AppSpacing.sm : 52,
          child: Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              StatusBadge(label: EnumLabels.listingType(listing.listingType), kind: isRent ? BadgeKind.rent : BadgeKind.sale),
              if (urgency != null) _UrgencyTag(hot: urgency.tier == AgreementTier.hotDeal),
            ],
          ),
        ),
        if (onFavorite != null)
          Positioned(
            top: 2,
            right: 2,
            child: IconButton(
              tooltip: isFavorite ? 'Remove from favourites' : 'Add to favourites',
              onPressed: onFavorite,
              icon: Container(
                padding: const EdgeInsets.all(7),
                decoration: const BoxDecoration(color: AppColors.surface, shape: BoxShape.circle),
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 260),
                  transitionBuilder: (c, a) => ScaleTransition(scale: CurvedAnimation(parent: a, curve: Curves.easeOutBack), child: c),
                  child: Icon(
                    isFavorite ? Icons.favorite : Icons.favorite_border,
                    key: ValueKey(isFavorite),
                    size: 20,
                    color: isFavorite ? AppColors.error : AppColors.textSecondary,
                  ),
                ),
              ),
            ),
          ),
        Positioned(
          left: AppSpacing.sm,
          right: AppSpacing.sm,
          bottom: AppSpacing.sm,
          child: Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              if (listing.isBooked) const StatusBadge(label: 'Booked', kind: BadgeKind.danger, solid: true),
              if (listing.agentVerified) const _VerifiedTag(),
            ],
          ),
        ),
      ],
    );
  }

  /// A line that shrinks to fit a narrow card instead of overflowing.
  static Widget _oneLine(List<Widget> children) => FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Row(children: children),
      );
}

/// A listing's photo with rounded corners, or a quiet house while there is none.
class ListingPhotoBox extends StatelessWidget {
  const ListingPhotoBox({super.key, required this.url, this.radius = AppRadius.lg});

  final String url;
  final double radius;

  @override
  Widget build(BuildContext context) {
    const empty = ColoredBox(
      color: AppColors.primaryLight,
      child: Center(child: Icon(Icons.home_outlined, color: AppColors.primary, size: 40)),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: url.isEmpty
          ? empty
          : CachedNetworkImage(
              imageUrl: resolveMediaUrl(url),
              fit: BoxFit.cover,
              width: double.infinity,
              height: double.infinity,
              placeholder: (_, _) => const ColoredBox(color: AppColors.primaryLight),
              errorWidget: (_, _, _) => empty,
            ),
    );
  }
}

class _VerifiedTag extends StatelessWidget {
  const _VerifiedTag();

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: AppSpacing.xs),
        decoration: BoxDecoration(color: AppColors.night.withValues(alpha: 0.88), borderRadius: BorderRadius.circular(AppRadius.pill)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.verified, size: 14, color: AppColors.primaryNeon),
            const SizedBox(width: 5),
            Text('Verified partner', style: AppTextStyles.small.copyWith(color: AppColors.onNight, fontWeight: FontWeight.w700)),
          ],
        ),
      );
}

class _UrgencyTag extends StatelessWidget {
  const _UrgencyTag({required this.hot});
  final bool hot;

  @override
  Widget build(BuildContext context) {
    final color = hot ? AppColors.textOnPrimary : AppColors.textPrimary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: AppSpacing.xs),
      decoration: BoxDecoration(color: hot ? AppColors.errorDark : AppColors.warning, borderRadius: BorderRadius.circular(AppRadius.pill)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(hot ? Icons.local_offer_outlined : Icons.bolt_rounded, size: 14, color: color),
          const SizedBox(width: 4),
          Text(hot ? 'Hot Deal' : 'Priority', style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w700, color: color)),
        ],
      ),
    );
  }
}

class _Spec extends StatelessWidget {
  const _Spec(this.icon, this.label);

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(right: AppSpacing.md),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 18, color: AppColors.textMuted),
            const SizedBox(width: 5),
            Text(label, style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600)),
          ],
        ),
      );
}
