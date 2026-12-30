import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/theme/app_text_styles.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/enum_labels.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/change_partner_dialog.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/property_code.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/listing_detail.dart';
import '../../../providers/agent_auth_provider.dart';
import '../../../providers/customer_auth_provider.dart';
import '../search/widgets/listing_card.dart';
import 'booking_sheet.dart';
import 'listing_verify_card.dart';
import '../../../services/cart_watch_service.dart';
import '../../../services/public_listings_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/photo_tag_tile.dart';

class ListingDetailScreen extends StatefulWidget {
  const ListingDetailScreen({super.key, required this.slug, this.photo, this.shop});

  final String slug;

  /// Code of the partner whose QR led here, while the buyer has not paid yet.
  final String? shop;

  /// The card's photo it was opened from; it is on screen (and flies in) before the listing has loaded.
  final ListingPhoto? photo;

  @override
  State<ListingDetailScreen> createState() => _ListingDetailScreenState();
}

class _ListingDetailScreenState extends State<ListingDetailScreen> with WidgetsBindingObserver {
  late final PublicListingsService _service;
  late Future<ListingDetail> _future;
  final _pageController = PageController();
  int _imageIndex = 0;
  bool _unlocking = false;
  bool _buzzing = false;
  bool _changing = false;
  bool _booking = false; // the pay page is open in the browser
  Timer? _refresh;
  // The last loaded listing: kept on screen while a refresh (after Buzzer / unlock) is in flight, so the page never flashes a spinner.
  ListingDetail? _detail;

  @override
  void initState() {
    super.initState();
    _service = PublicListingsService(ApiClient.instance.dio);
    _future = _service.getListingDetail(widget.slug);
    WidgetsBinding.instance.addObserver(this);
  }

  /// Coming back from the pay page: read the listing again so it shows Booked.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _booking) {
      _booking = false;
      setState(() { _future = _service.getListingDetail(widget.slug); });
    }
  }

  Future<void> _handleBook(ListingDetail listing) async {
    final customerAuth = context.read<CustomerAuthProvider>();
    if (!customerAuth.isBuyer) {
      context.push('${RoutePaths.buyerLogin}?from=${Uri.encodeComponent(RoutePaths.listingDetailPath(widget.slug))}');
      return;
    }
    final done = await showBookingSheet(context, service: _service, listing: listing);
    if (done == true && mounted) setState(() { _future = _service.getListingDetail(widget.slug); });
  }

  Future<void> _handleMeeting(ListingDetail listing) async {
    if (!context.read<CustomerAuthProvider>().isBuyer) {
      context.push('${RoutePaths.buyerLogin}?from=${Uri.encodeComponent(RoutePaths.listingDetailPath(widget.slug))}');
      return;
    }
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now.add(const Duration(days: 1)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 59)),
      // Flutter's own switch icons are not in the installed release's icon font (see test/icons_test.dart).
      helpText: 'Meeting date',
      switchToInputEntryModeIcon: const Icon(Icons.edit_note),
      switchToCalendarEntryModeIcon: const Icon(Icons.event_outlined),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 11, minute: 0),
      helpText: 'Meeting time',
      switchToInputEntryModeIcon: const Icon(Icons.edit_note),
      switchToTimerEntryModeIcon: const Icon(Icons.hourglass_top),
    );
    if (time == null || !mounted) return;
    final at = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    final messenger = ScaffoldMessenger.of(context);
    final when = '${MaterialLocalizations.of(context).formatMediumDate(at)}, ${time.format(context)}';
    String message;
    try {
      await _service.scheduleMeeting(listing.id, at);
      message = 'Meeting set for $when. The partner has been told.';
    } on ApiException catch (e) {
      message = e.code.contains(' ') ? e.code : errorMessageFor(e);
    }
    messenger.showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _refresh?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  /// While the buzzer is still widening, re-read the listing now and then so a partner who accepts shows up under the property.
  void _watchBuzz(ListingDetail d) {
    _refresh?.cancel();
    if (d.buzz?.ringing != true) return;
    _refresh = Timer(const Duration(seconds: 10), () {
      if (!mounted) return;
      setState(() { _future = _service.getListingDetail(widget.slug); });
    });
  }

  Future<void> _handleUnlock() async {
    if (!context.read<CustomerAuthProvider>().isBuyer && !context.read<AgentAuthProvider>().isLoggedIn) {
      context.push(
        '${RoutePaths.buyerLogin}?from=${Uri.encodeComponent(RoutePaths.listingDetailPath(widget.slug, shop: widget.shop))}',
      );
      return;
    }

    setState(() { _unlocking = true; });
    try {
      await _service.unlockListing(widget.slug, shopCode: context.read<CustomerAuthProvider>().isBuyer ? widget.shop : null);
      if (!mounted) return;
      setState(() { _future = _service.getListingDetail(widget.slug); });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unlocked — contact details below.')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    } finally {
      if (mounted) setState(() { _unlocking = false; });
    }
  }

  /// Number verified: show the full details and ring the listing's partner right away; the partner calls the
  /// buyer about the payment, the site visit and the rest of the details.
  Future<void> _afterVerified() async {
    setState(() { _future = _service.getListingDetail(widget.slug); });
    try {
      final buzz = await _service.buzz(widget.slug);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Verified. ${buzz.note ?? 'The listing partner is being buzzed now and will call you about the visit and details.'}')),
      );
      setState(() { _future = _service.getListingDetail(widget.slug); });
    } catch (_) {
      // The buzzer can also be rung again later from the unlocked section.
    }
  }

  Future<void> _handleBuzz() async {
    setState(() { _buzzing = true; });
    try {
      final buzz = await _service.buzz(widget.slug);
      if (!mounted) return;
      setState(() { _future = _service.getListingDetail(widget.slug); });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(buzz.note ?? 'Buzzer sent. The listing partner is ringing now; nearby partners follow every minute.')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      // The server explains itself ("Please wait 40 seconds…"); known codes get the usual wording.
      final msg = e.code.contains(' ') ? e.code : errorMessageFor(e);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
    } finally {
      if (mounted) setState(() { _buzzing = false; });
    }
  }

  Future<void> _changePartner() async {
    final reason = await askChangePartnerReason(context, only: kBuyerChangeReasons);
    if (reason == null || !mounted) return;
    setState(() { _changing = true; });
    String message;
    try {
      await _service.changePartner(reason);
      message = 'Done. Press the Buzzer to get a new channel partner.';
    } on ApiException catch (e) {
      message = e.code.contains(' ') ? e.code : errorMessageFor(e);
    }
    if (!mounted) return;
    setState(() {
      _changing = false;
      _future = _service.getListingDetail(widget.slug);
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  /// The Buzzer button and the line that says who is being rung. Nothing for a buyer who has a partner.
  List<Widget> _buzzer(ListingDetail listing) => [
        if (listing.canBuzz || (listing.yourPartner == null && (listing.buzz?.acceptedBy.isNotEmpty ?? false))) ...[
          const SizedBox(height: AppSpacing.md),
          _BuzzStatus(buzz: listing.buzz, changing: listing.changingPartner),
        ],
        if (listing.canBuzz) ...[
          const SizedBox(height: AppSpacing.sm),
          _BuzzButton(
            firstTime: listing.buzz == null,
            waitSeconds: listing.buzz?.rebuzzInSeconds ?? 0,
            busy: _buzzing,
            onPressed: _handleBuzz,
          ),
        ],
      ];

  Future<void> _addToCart() async {
    final customerAuth = context.read<CustomerAuthProvider>();
    if (!customerAuth.isBuyer) {
      context.push('${RoutePaths.buyerLogin}?from=${Uri.encodeComponent(RoutePaths.listingDetailPath(widget.slug))}');
      return;
    }
    try {
      final detail = await _future;
      final inCart = await CartWatchService(ApiClient.instance.dio).toggleCart(agentListingId: detail.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(inCart ? 'Added to cart' : 'Removed from cart')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e is ApiException ? errorMessageFor(e) : 'Something went wrong.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    // Another partner looking for their buyer: no booking, meeting or rating, but the listing partner's number to call.
    final partner = context.select<AgentAuthProvider, bool>((a) => a.isLoggedIn);
    return Scaffold(
      appBar: BackAppBar(title: const Text('Listing details'), actions: [
        IconButton(
          icon: const Icon(Icons.add_shopping_cart_outlined),
          tooltip: 'Add to cart',
          onPressed: _addToCart,
        ),
        IconButton(
          icon: const Icon(Icons.shopping_cart_outlined),
          tooltip: 'Open cart',
          onPressed: () => context.push(RoutePaths.buyerCart),
        ),
      ]),
      body: FutureBuilder<ListingDetail>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done && _detail == null) {
            return _loading();
          }
          if (snapshot.hasError && _detail == null) {
            final message = snapshot.error is ApiException
                ? errorMessageFor(snapshot.error as ApiException)
                : 'Something went wrong.';
            return ErrorView(
              message: message,
              onRetry: () => setState(() {
                _future = _service.getListingDetail(widget.slug);
              }),
            );
          }

          final listing = snapshot.data ?? _detail!;
          _detail = listing;
          WidgetsBinding.instance.addPostFrameCallback((_) => _watchBuzz(listing));
          final isRent = listing.listingType == 'RENT';

          return ListView(
            padding: EdgeInsets.zero,
            children: [
              _photos(listing),
              Padding(
                padding: const EdgeInsets.all(AppSpacing.screenH),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _DetailCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: AppSpacing.sm,
                            runSpacing: AppSpacing.xs,
                            children: [
                              StatusBadge(
                                label: EnumLabels.listingType(listing.listingType),
                                kind: isRent ? BadgeKind.rent : BadgeKind.sale,
                              ),
                              StatusBadge(
                                label: EnumLabels.propertyType(listing.propertyType),
                                kind: BadgeKind.neutral,
                              ),
                              if (listing.isBooked) const StatusBadge(label: 'Booked', kind: BadgeKind.danger, solid: true),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                          FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerLeft,
                            child: Text(
                              Formatters.price(listing.price, perMonth: isRent),
                              style: AppTextStyles.display,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(listing.title, style: AppTextStyles.h2),
                          const SizedBox(height: AppSpacing.xs),
                          Row(
                            children: [
                              const Icon(Icons.place_outlined,
                                  size: 16, color: AppColors.textSecondary),
                              const SizedBox(width: AppSpacing.xs),
                              Expanded(
                                child: Text(
                                  listing.locality != null
                                      ? '${listing.locality}, ${listing.city}'
                                      : listing.city,
                                  style: Theme.of(context).textTheme.bodyMedium,
                                ),
                              ),
                            ],
                          ),
                          if (listing.propertyCode case final code?) ...[const SizedBox(height: AppSpacing.sm), PropertyCode(code)],
                          const SizedBox(height: AppSpacing.md),
                          Wrap(
                            runSpacing: AppSpacing.xs,
                            children: [
                              if (listing.bedrooms != null)
                                _Meta(
                                    icon: Icons.bed_outlined,
                                    label: '${listing.bedrooms} BHK'),
                              if (listing.bathrooms != null)
                                _Meta(
                                    icon: Icons.bathtub_outlined,
                                    label: '${listing.bathrooms} Baths'),
                              if (listing.areaSqft != null)
                                _Meta(
                                    icon: Icons.square_foot,
                                    label: '${listing.areaSqft} sqft'),
                            ],
                          ),
                        ],
                      ),
                    ),
                    if (listing.detailsLocked) ...[
                      // A booked property asks for no OTP: nobody can be buzzed for it any more.
                      if (!listing.isBooked) ...[
                        const SizedBox(height: AppSpacing.md),
                        ListingVerifyCard(onVerified: _afterVerified),
                      ],
                    ] else ...[
                    if (listing.specs.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.md),
                      _DetailCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Property details', style: Theme.of(context).textTheme.titleMedium),
                            const SizedBox(height: AppSpacing.sm),
                            for (final row in listing.specs)
                              Padding(
                                padding: const EdgeInsets.symmetric(vertical: 4),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Expanded(flex: 5, child: Text(row.label, style: AppTextStyles.caption)),
                                    Expanded(flex: 6, child: Text(row.value, style: AppTextStyles.bodyBold)),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.md),
                    _DetailCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Description', style: Theme.of(context).textTheme.titleMedium),
                          const SizedBox(height: AppSpacing.xs),
                          Text(listing.description, style: Theme.of(context).textTheme.bodyMedium),
                          if (listing.amenityList.isNotEmpty) ...[
                            const Divider(height: AppSpacing.xl),
                            Text('Amenities', style: Theme.of(context).textTheme.titleMedium),
                            const SizedBox(height: AppSpacing.sm),
                            Wrap(
                              spacing: AppSpacing.sm,
                              runSpacing: AppSpacing.sm,
                              children: listing.amenityList
                                  .map((a) => Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: AppSpacing.s12, vertical: AppSpacing.sm),
                                        decoration: BoxDecoration(
                                          color: AppColors.primaryLight,
                                          borderRadius: BorderRadius.circular(AppRadius.pill),
                                        ),
                                        child: Text(a,
                                            style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w500)),
                                      ))
                                  .toList(),
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (listing.nearby.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.md),
                      _DetailCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Nearby places', style: Theme.of(context).textTheme.titleMedium),
                            const SizedBox(height: AppSpacing.xs),
                            Text('Found automatically from the map', style: AppTextStyles.caption),
                            const SizedBox(height: AppSpacing.sm),
                            for (final place in listing.nearby)
                              Padding(
                                padding: const EdgeInsets.symmetric(vertical: 6),
                                child: Row(
                                  children: [
                                    Container(
                                      width: 40,
                                      height: 40,
                                      alignment: Alignment.center,
                                      decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
                                      child: Text(place.emoji, style: AppTextStyles.h2),
                                    ),
                                    const SizedBox(width: AppSpacing.s12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(place.category, style: AppTextStyles.bodyBold),
                                          if (place.name.isNotEmpty) Text(place.name, style: AppTextStyles.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
                                        ],
                                      ),
                                    ),
                                    Padding(
                                      padding: const EdgeInsets.only(left: AppSpacing.sm),
                                      child: Text('${place.distanceKm} km', style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                    if (listing.videoUrls.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.md),
                      _VideoToursCard(listing: listing),
                    ],
                    ],
                    const SizedBox(height: AppSpacing.md),
                    // Booked by somebody else: no address, partner, Book now or buzzer, only the property above.
                    if (listing.detailsLocked || (listing.isBooked && !listing.unlocked))
                      const SizedBox.shrink()
                    else if (!listing.unlocked)
                      Container(
                        padding: const EdgeInsets.all(AppSpacing.md),
                        decoration: BoxDecoration(
                          color: AppColors.primaryLight,
                          borderRadius: BorderRadius.circular(AppRadius.lg),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.lock_outline, color: AppColors.primary),
                                const SizedBox(width: AppSpacing.sm),
                                Expanded(
                                  child: Text(
                                    partner
                                        ? 'Does your buyer like this property? Open it for ₹${listing.unlockFee} to see the full address, and the name and number of the partner who has it.'
                                        : 'Full address and channel partner contact unlock after a ₹${listing.unlockFee} payment.',
                                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                          color: AppColors.textSecondary,
                                        ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: AppSpacing.md),
                            AppButton(
                              label: _unlocking ? 'Unlocking…' : 'Unlock for ₹${listing.unlockFee}',
                              expand: true,
                              loading: _unlocking,
                              onPressed: _handleUnlock,
                            ),
                            ..._buzzer(listing),
                          ],
                        ),
                      )
                    else
                      _DetailCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(Icons.verified, size: 20, color: AppColors.success),
                                const SizedBox(width: AppSpacing.sm),
                                Text('Unlocked', style: AppTextStyles.bodyBold),
                              ],
                            ),
                            const SizedBox(height: AppSpacing.md),
                            _ContactRow(
                              icon: Icons.place_outlined,
                              label: 'Address',
                              value: listing.exactAddress ?? '—',
                            ),
                            if (!partner && !listing.isBooked && (listing.agentCode != null || listing.partners.isNotEmpty))
                              Padding(
                                padding: const EdgeInsets.only(top: AppSpacing.sm),
                                child: AppButton(
                                  label: 'Schedule meeting',
                                  icon: Icons.event_outlined,
                                  variant: AppButtonVariant.secondary,
                                  expand: true,
                                  onPressed: () => _handleMeeting(listing),
                                ),
                              ),
                            if (listing.latitude != null && listing.longitude != null || (listing.exactAddress ?? '').isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: AppSpacing.sm),
                                child: AppButton(
                                  label: 'Get directions',
                                  icon: Icons.place_outlined,
                                  variant: AppButtonVariant.secondary,
                                  expand: true,
                                  onPressed: () => launchUrl(
                                    Uri.parse(listing.latitude != null && listing.longitude != null
                                        ? 'https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}'
                                        : 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(listing.exactAddress!)}'),
                                    mode: LaunchMode.externalApplication,
                                  ),
                                ),
                              ),
                            if (!partner && !listing.isBooked && (listing.agentCode != null || listing.partners.isNotEmpty))
                              Padding(
                                padding: const EdgeInsets.only(top: AppSpacing.sm),
                                child: AppButton(label: 'Book now', expand: true, onPressed: () => _handleBook(listing)),
                              ),
                            if (listing.partners.isNotEmpty)
                              for (final p in listing.partners) ...[
                                _ContactRow(
                                  icon: Icons.badge_outlined,
                                  label: !p.attached ? 'Listed by partner' : p.phone != null ? 'Channel partner' : 'Also working on this property',
                                  value: p.code != null ? '${p.name} (${p.code})' : p.name,
                                ),
                                if (p.shopName != null && !p.attached)
                                  _ContactRow(icon: Icons.storefront_outlined, label: 'Shop', value: p.shopName!),
                                if (p.phone != null)
                                  _ContactRow(icon: Icons.call_outlined, label: 'Phone', value: p.phone!),
                                if (partner && p.phone != null) _PartnerButtons(phone: p.phone!, title: listing.title),
                              ]
                            else ...[
                              if (listing.agentName != null)
                                _ContactRow(
                                  icon: Icons.badge_outlined,
                                  label: 'Channel Partner',
                                  value: listing.agentCode != null ? '${listing.agentName} (${listing.agentCode})' : listing.agentName!,
                                ),
                              if (listing.shopName != null)
                                _ContactRow(icon: Icons.storefront_outlined, label: 'Shop', value: listing.shopName!),
                              if (listing.agentPhone != null)
                                _ContactRow(icon: Icons.call_outlined, label: 'Phone', value: listing.agentPhone!),
                            ],
                            ..._buzzer(listing),
                          ],
                        ),
                      ),
                    if (listing.yourPartner != null) ...[
                      const SizedBox(height: AppSpacing.md),
                      _YourPartnerCard(listing.yourPartner!, changing: _changing, onChange: _changePartner),
                    ],
                    if (!partner && listing.agentCode != null) ...[
                      const SizedBox(height: AppSpacing.lg),
                      AppButton(
                        label: 'Rate this channel partner',
                        variant: AppButtonVariant.secondary,
                        expand: true,
                        onPressed: () => context.push(
                          RoutePaths.rateAgentPath(listing.agentCode!),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  static const _photoPadding = EdgeInsets.fromLTRB(AppSpacing.screenH, AppSpacing.s12, AppSpacing.screenH, 0);
  static const _photoRatio = 4 / 3;

  Widget _hero(Widget child) => widget.photo == null ? child : Hero(tag: widget.photo!.tag, child: child);

  Widget _loading() => ListView(
        physics: const NeverScrollableScrollPhysics(),
        children: [
          Padding(
            padding: _photoPadding,
            child: AspectRatio(
              aspectRatio: _photoRatio,
              child: widget.photo == null
                  ? const Skeleton(height: double.infinity, radius: AppRadius.xl)
                  : _hero(ListingPhotoBox(url: widget.photo!.url, radius: AppRadius.xl)),
            ),
          ),
          const Padding(
            padding: EdgeInsets.all(AppSpacing.screenH),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Skeleton(width: 150, height: 28),
                SizedBox(height: AppSpacing.s12),
                Skeleton(height: 20),
                SizedBox(height: AppSpacing.s12),
                Skeleton(width: 200),
                SizedBox(height: AppSpacing.lg),
                Skeleton(height: 120, radius: AppRadius.lg),
              ],
            ),
          ),
        ],
      );

  Widget _photos(ListingDetail listing) {
    final images = listing.images;
    final tag = _imageIndex < images.length && images[_imageIndex].category != 'OTHER' ? kPhotoTags[images[_imageIndex].category] : null;
    Widget pill(String text) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(color: AppColors.night.withValues(alpha: 0.82), borderRadius: BorderRadius.circular(AppRadius.pill)),
          child: Text(text, style: AppTextStyles.small.copyWith(color: AppColors.onNight, fontWeight: FontWeight.w700)),
        );
    return Padding(
      padding: _photoPadding,
      child: AspectRatio(
        aspectRatio: _photoRatio,
        child: Stack(
          fit: StackFit.expand,
          children: [
            _hero(
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.xl),
                child: images.isEmpty
                    ? const ListingPhotoBox(url: '', radius: 0)
                    : PageView(
                        controller: _pageController,
                        onPageChanged: (i) => setState(() { _imageIndex = i; }),
                        children: [for (final img in images) ListingPhotoBox(url: img.url, radius: 0)],
                      ),
              ),
            ),
            // Which room the photo on screen shows.
            if (tag != null) Positioned(left: AppSpacing.s12, bottom: AppSpacing.s12, child: pill(tag)),
            if (images.length > 1) Positioned(right: AppSpacing.s12, bottom: AppSpacing.s12, child: pill('${_imageIndex + 1} / ${images.length}')),
          ],
        ),
      ),
    );
  }
}

/// The Buzzer button. After a ring it shows "Buzz again in Ns" and counts down every second until it can be pressed.
class _BuzzButton extends StatefulWidget {
  const _BuzzButton({required this.firstTime, required this.waitSeconds, required this.busy, required this.onPressed});
  final bool firstTime;
  final int waitSeconds;
  final bool busy;
  final VoidCallback onPressed;

  @override
  State<_BuzzButton> createState() => _BuzzButtonState();
}

class _BuzzButtonState extends State<_BuzzButton> {
  Timer? _ticker;
  late DateTime _readyAt;

  @override
  void initState() {
    super.initState();
    _setDeadline();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _left > 0) setState(() {});
    });
  }

  @override
  void didUpdateWidget(covariant _BuzzButton old) {
    super.didUpdateWidget(old);
    // Unrelated rebuilds must not restart the countdown; only a fresh value from the server does.
    if (old.waitSeconds != widget.waitSeconds) _setDeadline();
  }

  void _setDeadline() => _readyAt = DateTime.now().add(Duration(seconds: widget.waitSeconds));

  int get _left {
    final ms = _readyAt.difference(DateTime.now()).inMilliseconds;
    return ms <= 0 ? 0 : (ms / 1000).ceil();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final left = _left;
    final label = widget.busy
        ? 'Ringing…'
        : left > 0
            ? 'Buzz again in ${left}s'
            : (widget.firstTime ? 'Buzzer – ring partners' : 'Buzz again');
    return AppButton(
      label: label,
      icon: Icons.notifications_active_outlined,
      expand: true,
      loading: widget.busy,
      onPressed: (widget.busy || left > 0) ? null : widget.onPressed,
    );
  }
}

/// One line under the Buzzer button: who is being rung right now, or who accepted.
class _BuzzStatus extends StatelessWidget {
  const _BuzzStatus({required this.buzz, required this.changing});
  final BuzzState? buzz;
  final bool changing;

  @override
  Widget build(BuildContext context) {
    final b = buzz;
    String text;
    IconData icon = Icons.notifications_active_outlined;
    Color color = AppColors.textSecondary;
    if (b == null) {
      text = '${changing ? 'You left your earlier channel partner. ' : ''}Press Buzzer and the listing partner is rung first. If nobody picks up, partners within 5, 10 and 15 km are rung, one step every minute, and then all partners.';
    } else if (b.acceptedBy.isNotEmpty) {
      text = 'Accepted by ${b.acceptedBy.join(', ')} – they will contact you.${b.ringing ? ' Still ringing more partners…' : ''}';
      icon = Icons.verified;
      color = AppColors.successDark;
    } else if (b.ringing) {
      text = 'Ringing ${b.stage}… the next group is rung every minute until someone accepts.';
      icon = Icons.notifications_active_outlined;
      color = AppColors.primaryDark;
    } else {
      text = b.note ?? 'Nobody has accepted yet. You can buzz again.';
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: AppSpacing.sm),
        Expanded(child: Text(text, style: AppTextStyles.caption.copyWith(color: color))),
      ],
    );
  }
}

/// Call or message the partner who has the property (shown to another partner who opened it for a buyer).
class _PartnerButtons extends StatelessWidget {
  const _PartnerButtons({required this.phone, required this.title});
  final String phone;
  final String title;

  @override
  Widget build(BuildContext context) {
    final digits = phone.replaceAll(RegExp(r'\D'), '');
    final text = 'Hello, I am also a channel partner. I have a buyer for your property "$title".';
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm, bottom: AppSpacing.sm),
      child: Row(
        children: [
          Expanded(child: AppButton(label: 'Call', icon: Icons.call, expand: true, onPressed: () => launchUrl(Uri(scheme: 'tel', path: phone)))),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: AppButton(
              label: 'WhatsApp',
              icon: Icons.chat,
              expand: true,
              variant: AppButtonVariant.secondary,
              onPressed: () => launchUrl(
                Uri.parse('https://wa.me/${digits.length == 10 ? '91$digits' : digits}?text=${Uri.encodeComponent(text)}'),
                mode: LaunchMode.externalApplication,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Stands where the Buzzer would be: a buyer has one partner, who helps with every property, until they change them.
class _YourPartnerCard extends StatelessWidget {
  const _YourPartnerCard(this.p, {required this.changing, required this.onChange});
  final YourPartner p;
  final bool changing;
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) => _DetailCard(
        child: p.name == null
            ? Text(
                'Your buzzer for "${p.waitingFor}" is still open. The partner who accepts it will help you with every property. '
                'If nobody accepts within 24 hours, you can ring on another property.',
                style: AppTextStyles.body,
              )
            : Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _ContactRow(icon: Icons.verified_user_outlined, label: 'Your partner', value: p.code == null ? p.name! : '${p.name} (${p.code})'),
                  const SizedBox(height: AppSpacing.sm),
                  Text('Tell them which property you like. They will arrange the visit for every property.', style: AppTextStyles.caption),
                  if (p.phone != null) ...[
                    const SizedBox(height: AppSpacing.md),
                    AppButton(
                      label: 'Call ${p.phone}',
                      icon: Icons.call,
                      expand: true,
                      onPressed: () => launchUrl(Uri(scheme: 'tel', path: p.phone)),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.sm),
                  AppButton(
                    label: 'Change channel partner',
                    variant: AppButtonVariant.secondary,
                    expand: true,
                    loading: changing,
                    onPressed: changing ? null : onChange,
                  ),
                ],
              ),
      );
}

class _DetailCard extends StatelessWidget {
  const _DetailCard({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => SizedBox(width: double.infinity, child: AppCard(child: child));
}

class _ContactRow extends StatelessWidget {
  const _ContactRow({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: AppColors.primary),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: Theme.of(context).textTheme.bodySmall),
                Text(value,
                    style: Theme.of(context)
                        .textTheme
                        .bodyMedium
                        ?.copyWith(fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: AppSpacing.md),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 20, color: AppColors.primary),
          const SizedBox(width: AppSpacing.xs),
          Text(label, style: Theme.of(context).textTheme.bodyMedium),
        ],
      ),
    );
  }
}

class _VideoToursCard extends StatelessWidget {
  const _VideoToursCard({required this.listing});

  final ListingDetail listing;

  String? _extractYoutubeId(String url) {
    final regExp = RegExp(
      r'(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))([\w-]{11})',
      caseSensitive: false,
    );
    final match = regExp.firstMatch(url);
    return match?.group(1);
  }

  void _showVideoDialog(BuildContext context, String url, int index) {
    final ytId = _extractYoutubeId(url);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.play_circle_fill, color: AppColors.error),
            const SizedBox(width: AppSpacing.sm),
            Text('Video Tour #${index + 1}', style: AppTextStyles.h3),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (ytId != null) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.md),
                child: AspectRatio(
                  aspectRatio: 16 / 9,
                  child: CachedNetworkImage(
                    imageUrl: 'https://img.youtube.com/vi/$ytId/hqdefault.jpg',
                    fit: BoxFit.cover,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.s12),
            ],
            SelectableText(
              url,
              style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'Copy link or open video in your browser/app.',
              style: AppTextStyles.caption,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final videos = listing.videoUrls;
    if (videos.isEmpty) return const SizedBox.shrink();

    return _DetailCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Row(
                  children: [
                    const Icon(Icons.video_library_rounded, color: AppColors.primary, size: 24),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        'Videos & Virtual Tours',
                        style: Theme.of(context).textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.bold,
                            ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
                child: Text(
                  '${videos.length} ${videos.length == 1 ? "Video" : "Videos"}',
                  style: AppTextStyles.small.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'Virtual walkthroughs and property tours for this listing.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: AppSpacing.md),
          ...videos.asMap().entries.map((entry) {
            final idx = entry.key;
            final url = entry.value;
            final ytId = _extractYoutubeId(url);

            return Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: InkWell(
                onTap: () => _showVideoDialog(context, url, idx),
                borderRadius: BorderRadius.circular(AppRadius.md),
                child: Container(
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      ClipRRect(
                        borderRadius: const BorderRadius.horizontal(
                          left: Radius.circular(AppRadius.md),
                        ),
                        child: SizedBox(
                          width: 110,
                          height: 72,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (ytId != null)
                                CachedNetworkImage(
                                  imageUrl: 'https://img.youtube.com/vi/$ytId/hqdefault.jpg',
                                  fit: BoxFit.cover,
                                  errorWidget: (_, _, _) => Container(
                                    color: AppColors.textPrimary,
                                    child: const Icon(Icons.play_circle_fill, color: AppColors.error),
                                  ),
                                )
                              else
                                Container(
                                  color: AppColors.textPrimary,
                                  child: Icon(Icons.videocam_rounded, color: AppColors.surface.withValues(alpha: 0.7)),
                                ),
                              Center(
                                child: Container(
                                  padding: const EdgeInsets.all(AppSpacing.sm),
                                  decoration: BoxDecoration(
                                    color: AppColors.textPrimary.withValues(alpha: 0.55),
                                    shape: BoxShape.circle,
                                  ),
                                  child: const Icon(
                                    Icons.play_arrow_rounded,
                                    color: AppColors.textOnPrimary,
                                    size: 20,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm, horizontal: AppSpacing.xs),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  if (ytId != null) ...[
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                      decoration: BoxDecoration(
                                        color: AppColors.error,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: Text(
                                        'YouTube',
                                        style: AppTextStyles.small.copyWith(color: AppColors.textOnPrimary, fontWeight: FontWeight.w700),
                                      ),
                                    ),
                                    const SizedBox(width: AppSpacing.sm),
                                  ],
                                  Expanded(
                                    child: Text(
                                      'Video Tour #${idx + 1}',
                                      style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w700),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.xs),
                              Text(
                                url,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: AppTextStyles.small,
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Tap to view video',
                                style: AppTextStyles.small.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const Padding(
                        padding: EdgeInsets.only(right: AppSpacing.sm),
                        child: Icon(Icons.arrow_forward_ios, size: 16, color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ],
      ),
    );
  }
}
