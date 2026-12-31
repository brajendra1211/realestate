import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../core/widgets/with_amount_words.dart';
import '../../../core/utils/property_type_options.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/search_pill_field.dart';
import '../../../models/public_listing.dart';
import '../../../services/public_listings_service.dart';
import 'widgets/listing_card.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/property_type_sections.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  late final PublicListingsService _service;
  final _cityController = TextEditingController();
  String? _listingType; // null = any, else SALE/RENT
  Future<List<PublicListingSummary>>? _future;
  bool _initialized = false;

  // The backend's public /api/listings only accepts city/listingType (see
  // `PublicListingsService`), but the website's own /properties page filters
  // by propertyType/bedrooms/price too via a direct server-side query — we
  // replicate that here client-side over the same full result set, same
  // pattern already used for Home's "Verified agents"/"New this week" chips.
  String? _propertyType;
  int? _minBedrooms;
  int? _minPrice;
  int? _maxPrice;
  String? _propertyStatus;

  @override
  void initState() {
    super.initState();
    _service = PublicListingsService(ApiClient.instance.dio);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // GoRouterState.of(context) depends on an InheritedWidget, which isn't
    // resolvable yet in initState() — this is the first safe place to read
    // the initial ?city= query param passed in from Home.
    if (_initialized) return;
    _initialized = true;
    final params = GoRouterState.of(context).uri.queryParameters;
    final initialCity = params['city'];
    if (initialCity != null) _cityController.text = initialCity;
    final initialListingType = params['listingType'];
    if (initialListingType == 'SALE' || initialListingType == 'RENT') {
      _listingType = initialListingType;
    }
    final initialPropertyType = params['propertyType'];
    if (initialPropertyType != null && initialPropertyType.isNotEmpty) {
      _propertyType = propertyTypeChoice(initialPropertyType);
    }
    final initialBedrooms = params['bedrooms'];
    if (initialBedrooms != null) {
      _minBedrooms = int.tryParse(initialBedrooms);
    }
    final initialMinPrice = params['minPrice'];
    if (initialMinPrice != null) {
      _minPrice = num.tryParse(initialMinPrice)?.round();
    }
    final initialMaxPrice = params['maxPrice'];
    if (initialMaxPrice != null) {
      _maxPrice = num.tryParse(initialMaxPrice)?.round();
    }
    final initialStatus = params['propertyStatus'];
    if (kPropertyStatusOptions.any((o) => o.$2 == initialStatus)) {
      _propertyStatus = initialStatus;
    }
    _search();
  }

  void _search() {
    setState(() {
      _future = _service.getListings(city: _cityController.text.trim(), listingType: _listingType);
    });
  }

  int get _filterCount => [_propertyType, _minBedrooms, _propertyStatus, _minPrice ?? _maxPrice].nonNulls.length;

  void _clearFilters() {
    setState(() {
      _propertyType = _propertyStatus = null;
      _minBedrooms = _minPrice = _maxPrice = null;
      _cityController.clear();
      _listingType = null;
    });
    _search();
  }

  bool _matchesExtraFilters(PublicListingSummary listing) {
    if (_propertyType != null && !propertyTypeMatches(listing.propertyType, _propertyType!)) {
      return false;
    }
    if (_minBedrooms != null && (listing.bedrooms ?? 0) < _minBedrooms!) {
      return false;
    }
    if (_propertyStatus != null && listing.propertyStatus != _propertyStatus) {
      return false;
    }
    if (_minPrice != null && listing.price < _minPrice!) return false;
    if (_maxPrice != null && listing.price > _maxPrice!) return false;
    return true;
  }

  Future<void> _openFilterSheet() async {
    final result = await showAppBottomSheet<_ExtraFilters>(
      context: context,
      title: 'Filters',
      builder: (context) => _FilterSheet(
        initial: _ExtraFilters(
          propertyType: _propertyType,
          minBedrooms: _minBedrooms,
          minPrice: _minPrice,
          maxPrice: _maxPrice,
          propertyStatus: _propertyStatus,
        ),
      ),
    );
    if (result == null) return;
    setState(() {
      _propertyType = result.propertyType;
      _minBedrooms = result.minBedrooms;
      _minPrice = result.minPrice;
      _maxPrice = result.maxPrice;
      _propertyStatus = result.propertyStatus;
    });
    _search();
  }

  @override
  void dispose() {
    _cityController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: const Text('Explore'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(72),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.screenH, 0, AppSpacing.screenH, AppSpacing.md),
            child: SearchPillField(
              controller: _cityController,
              hintText: 'City or locality',
              onSubmitted: (_) => _search(),
              onFilterTap: _openFilterSheet,
              filterCount: _filterCount,
            ),
          ),
        ),
      ),
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: () async {
          _search();
          try {
            await _future;
          } catch (_) {} // shown by the list itself
        },
        child: FutureBuilder<List<PublicListingSummary>>(
          future: _future,
          builder: (context, snapshot) {
            final done = snapshot.connectionState == ConnectionState.done;
            // The same search as last time is on screen at once, the fresh answer replaces it.
            final seen = PublicListingsService.lastSeen(city: _cityController.text.trim(), listingType: _listingType);
            final all = done ? snapshot.data ?? seen : seen;
            final homes = all?.where(_matchesExtraFilters).toList();
            return CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                SliverToBoxAdapter(child: _typeChips(homes?.length)),
                if (homes == null)
                  done
                      ? SliverFillRemaining(
                          hasScrollBody: false,
                          child: ErrorView(
                            message: snapshot.error is ApiException ? errorMessageFor(snapshot.error as ApiException) : 'Something went wrong.',
                            onRetry: _search,
                          ),
                        )
                      : _cards(2, (_, _) => const ListingCardSkeleton())
                else if (homes.isEmpty)
                  SliverFillRemaining(hasScrollBody: false, child: _nothing())
                else
                  _cards(homes.length, (context, i) {
                    final l = homes[i];
                    final tag = 'explore-${l.id}';
                    return ListingCard(
                      listing: l,
                      photoTag: tag,
                      onTap: () => context.push(RoutePaths.listingDetailPath(l.slug), extra: (tag: tag, url: l.coverImageUrl)),
                    );
                  }),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _typeChips(int? count) => Padding(
        padding: const EdgeInsets.fromLTRB(AppSpacing.screenH, AppSpacing.md, AppSpacing.screenH, AppSpacing.s12),
        child: Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.sm,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            for (final (label, type) in const [('Any', null), ('For Sale', 'SALE'), ('For Rent', 'RENT')])
              AppChip(
                label: label,
                selected: _listingType == type,
                onTap: () {
                  _listingType = type;
                  _search();
                },
              ),
            if (_propertyType != null)
              AppChip(
                label: propertyTypeShortLabel(_propertyType!),
                icon: Icons.close_rounded,
                selected: true,
                onTap: () {
                  _propertyType = null;
                  _search();
                },
              ),
            if (count != null && count > 0) Text(count == 1 ? '1 home' : '$count homes', style: AppTextStyles.caption),
          ],
        ),
      );

  /// One card per row on a phone, more side by side on a wide screen.
  Widget _cards(int count, Widget Function(BuildContext, int) item) {
    final room = MediaQuery.sizeOf(context).width - 2 * AppSpacing.screenH;
    final columns = (room / 460).ceil();
    final width = (room - (columns - 1) * AppSpacing.md) / columns;
    return SliverPadding(
      padding: const EdgeInsets.fromLTRB(AppSpacing.screenH, 0, AppSpacing.screenH, AppSpacing.lg),
      sliver: SliverGrid.builder(
        itemCount: count,
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns,
          mainAxisSpacing: AppSpacing.md,
          crossAxisSpacing: AppSpacing.md,
          mainAxisExtent: listingCardExtent(context, width),
        ),
        itemBuilder: item,
      ),
    );
  }

  Widget _nothing() => Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const EmptyState(message: 'No homes match this search yet. Tell partners what you need and they will look for you.'),
          AppButton(
            label: 'Post my requirement',
            onPressed: () => context.push('${RoutePaths.buyerDispatch}?purpose=${_listingType == 'SALE' ? 'BUY' : 'RENT'}'),
          ),
          TextButton(onPressed: _clearFilters, child: const Text('Clear the search')),
        ],
      );
}

class _ExtraFilters {
  const _ExtraFilters({
    this.propertyType,
    this.minBedrooms,
    this.minPrice,
    this.maxPrice,
    this.propertyStatus,
  });

  final String? propertyStatus;
  final String? propertyType;
  final int? minBedrooms;
  final int? minPrice;
  final int? maxPrice;
}

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial});

  final _ExtraFilters initial;

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late String? _propertyType = widget.initial.propertyType;
  late int? _minBedrooms = widget.initial.minBedrooms;
  late String? _propertyStatus = widget.initial.propertyStatus;
  late final _minPriceController = TextEditingController(
    text: widget.initial.minPrice?.toString() ?? '',
  );
  late final _maxPriceController = TextEditingController(
    text: widget.initial.maxPrice?.toString() ?? '',
  );

  @override
  void dispose() {
    _minPriceController.dispose();
    _maxPriceController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            DropdownButtonFormField<String?>(
              initialValue: _propertyType,
              decoration: const InputDecoration(labelText: 'Property type'),
              isExpanded: true,
              items: propertyTypeDropdownItems(anyLabel: 'Any'),
              onChanged: (v) => setState(() {
                _propertyType = v;
              }),
            ),
            const SizedBox(height: AppSpacing.sm),
            DropdownButtonFormField<int?>(
              initialValue: _minBedrooms,
              decoration: const InputDecoration(labelText: 'Bedrooms'),
              items: const [
                DropdownMenuItem(value: null, child: Text('Any')),
                DropdownMenuItem(value: 1, child: Text('1+')),
                DropdownMenuItem(value: 2, child: Text('2+')),
                DropdownMenuItem(value: 3, child: Text('3+')),
                DropdownMenuItem(value: 4, child: Text('4+')),
                DropdownMenuItem(value: 5, child: Text('5+')),
                DropdownMenuItem(value: 6, child: Text('6+')),
              ],
              onChanged: (v) => setState(() {
                _minBedrooms = v;
              }),
            ),
            const SizedBox(height: AppSpacing.sm),
            DropdownButtonFormField<String?>(
              initialValue: _propertyStatus,
              decoration: const InputDecoration(labelText: 'Property status'),
              items: [
                const DropdownMenuItem(value: null, child: Text('Any')),
                for (final o in kPropertyStatusOptions) DropdownMenuItem(value: o.$2, child: Text(o.$1)),
              ],
              onChanged: (v) => setState(() {
                _propertyStatus = v;
              }),
            ),
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: [
                Expanded(
                  child: WithAmountWords(controller: _minPriceController, child: TextField(
                    controller: _minPriceController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Min price'),
                  )),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: WithAmountWords(controller: _maxPriceController, child: TextField(
                    controller: _maxPriceController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Max price'),
                  )),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
            Row(
              children: [
                Expanded(
                  child: AppButton(
                    label: 'Clear',
                    variant: AppButtonVariant.secondary,
                    expand: true,
                    onPressed: () =>
                        Navigator.of(context).pop(const _ExtraFilters()),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: AppButton(
                    label: 'Apply',
                    expand: true,
                    onPressed: () => Navigator.of(context).pop(
                      _ExtraFilters(
                        propertyType: _propertyType,
                        minBedrooms: _minBedrooms,
                        minPrice: int.tryParse(_minPriceController.text.trim()),
                        maxPrice: int.tryParse(_maxPriceController.text.trim()),
                        propertyStatus: _propertyStatus,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
