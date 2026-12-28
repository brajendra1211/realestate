
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../core/utils/amount_words.dart';
import '../../../core/widgets/area_rate.dart';
import '../../../core/utils/budget_options.dart';
import '../../../core/utils/property_type_options.dart';
import 'package:go_router/go_router.dart';

import '../../../core/config/app_brand.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/area_units.dart';
import '../../../core/utils/city_rates.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/area_converter.dart';
import '../calculators/property_calculators_card.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/gaj_converter.dart';
import '../../../core/widgets/place_field.dart';
import '../../../core/widgets/property_type_field.dart';
import '../../../core/widgets/property_type_sections.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/entrance.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/slide_toggle.dart';
import '../../../models/public_listing.dart';
import '../../../services/public_listings_service.dart';
import '../search/widgets/listing_card.dart';

const _chipLabels = ['All', 'Verified', 'New this week', 'Hot Deals'];

/// Horizontal screen padding: 16 on phones, 24 on wider screens.
EdgeInsets _pad(BuildContext context, {double top = 0, double bottom = 0}) {
  final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
  return EdgeInsets.fromLTRB(h, top, h, bottom);
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late final PublicListingsService _service;
  late Future<List<PublicListingSummary>> _future;
  int _activeChip = 0;
  final Set<String> _favorites = {};
  final _heroSearchController = TextEditingController();
  int _heroTab = 1; // 0: Rent, 1: Buy, 2: Sell, 3: Rent Out
  int? _selectedBhk;
  String? _heroPropertyType;
  String? _ownerPropertyType;
  final _ownerCity = TextEditingController();
  final _ownerLocality = TextEditingController(); // sector
  final _ownerPlace = PlacePick();
  final _ownerPrice = TextEditingController();
  final _ownerArea = TextEditingController(); // size in sq ft (homes, plots, office, shop, warehouse)
  final _ownerBusiness = TextEditingController(); // Business Setups: Hotel, Hospital, School ...
  final _ownerLand = TextEditingController();
  String _ownerLandUnit = 'Bigha';
  int? _ownerBhk;
  String? _ownerStatus; // Sell only: Ready to move / Under construction / New launch
  String? _heroStatus; // Buy only: same filter
  String? _selectedBudgetLabel;
  double? _selectedMinPrice;
  double? _selectedMaxPrice;

  @override
  void initState() {
    super.initState();
    _service = PublicListingsService(ApiClient.instance.dio);
    _future = _load();
  }

  @override
  void dispose() {
    _heroSearchController.dispose();
    _ownerCity.dispose();
    _ownerLocality.dispose();
    _ownerPrice.dispose();
    _ownerArea.dispose();
    _ownerBusiness.dispose();
    _ownerLand.dispose();
    super.dispose();
  }

  /// Rent and Rent Out show rental homes; Buy and Sell show homes for sale.
  String get _listingType => _heroTab == 0 || _heroTab == 3 ? 'RENT' : 'SALE';

  Future<List<PublicListingSummary>> _load() async =>
      _narrow(await (_activeChip == 3 ? _service.getHotDeals() : _service.getListings(listingType: _listingType)));

  /// What the same tab and chip showed last time, to have something on screen while the fresh list loads.
  List<PublicListingSummary>? get _lastSeen {
    final last = _activeChip == 3 ? PublicListingsService.lastSeen(hot: true) : PublicListingsService.lastSeen(listingType: _listingType);
    return last == null ? null : _narrow(last);
  }

  // The server filters by listingType; "Verified" and "New this week" are narrowed here.
  List<PublicListingSummary> _narrow(List<PublicListingSummary> all) {
    final weekAgo = DateTime.now().subtract(const Duration(days: 7));
    return switch (_activeChip) {
      1 => all.where((l) => l.agentVerified).toList(),
      2 => all.where((l) => l.createdAt.isAfter(weekAgo)).toList(),
      3 => all.where((l) => l.listingType == _listingType).toList(),
      _ => all,
    };
  }

  void _goSearch({
    String? city,
    String? listingType,
    String? propertyType,
    int? bedrooms,
    double? minPrice,
    double? maxPrice,
    String? propertyStatus,
  }) {
    final params = <String, String>{
      if (city != null && city.isNotEmpty) 'city': city,
      if (listingType != null && listingType.isNotEmpty) 'listingType': listingType,
      if (propertyType != null && propertyType.isNotEmpty) 'propertyType': propertyType,
      if (bedrooms != null) 'bedrooms': bedrooms.toString(),
      if (minPrice != null) 'minPrice': '${minPrice.round()}',
      if (maxPrice != null) 'maxPrice': '${maxPrice.round()}',
      if (propertyStatus != null) 'propertyStatus': propertyStatus,
    };
    context.push(
      params.isEmpty ? RoutePaths.search : '${RoutePaths.search}?${Uri(queryParameters: params).query}',
    );
  }

  void _executeHeroSearch() {
    // Only Rent and Buy search listings; Sell and Rent Out are owner flows (see _ownerTabCard).
    final listingType = _heroTab == 0 ? 'RENT' : 'SALE';
    _goSearch(
      city: _heroSearchController.text.trim(),
      listingType: listingType,
      propertyType: _heroPropertyType,
      bedrooms: propertyTypeHasBhk(_heroPropertyType) ? _selectedBhk : null,
      minPrice: _selectedMinPrice,
      maxPrice: _selectedMaxPrice,
      propertyStatus: _heroTab == 1 && propertyTypeHasStatus(_heroPropertyType) ? _heroStatus : null,
    );
  }

  Future<void> _pickHeroStatus() async {
    final options = <(String, String?)>[('Any status', null), ...kPropertyStatusOptions];
    final selected = await showAppBottomSheet<(String, String?)>(
      context: context,
      title: 'Property status',
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.only(bottom: AppSpacing.md),
        children: [
          for (final o in options)
            ListTile(
              title: Text(o.$1, style: AppTextStyles.body.copyWith(color: AppColors.textPrimary)),
              trailing: _heroStatus == o.$2 ? const Icon(Icons.check, color: AppColors.primary) : null,
              onTap: () => Navigator.of(ctx).pop(o),
            ),
        ],
      ),
    );
    if (selected != null && mounted) setState(() { _heroStatus = selected.$2; });
  }

  Future<void> _pickHeroBudget() async {
    final rent = _heroTab == 0;
    final steps = budgetSteps(rent: rent);
    int? min = _selectedMinPrice?.round();
    int? max = _selectedMaxPrice?.round();
    final applied = await showAppBottomSheet<bool>(
      context: context,
      title: rent ? 'Rent budget (per month)' : 'Budget',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          DropdownButtonFormField<int?> field(String label, int? value, List<int> options, void Function(int?) onChanged) {
            return DropdownButtonFormField<int?>(
              key: ValueKey('$label-$value-${options.length}'),
              initialValue: options.contains(value) ? value : null,
              isExpanded: true,
              decoration: InputDecoration(labelText: label),
              items: [
                DropdownMenuItem<int?>(value: null, child: Text(label == 'Min' ? 'No min' : 'No max')),
                for (final o in options) DropdownMenuItem<int?>(value: o, child: Text(formatBudget(o, rent: rent))),
              ],
              onChanged: (v) => setSheet(() => onChanged(v)),
            );
          }

          return Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, 0, AppSpacing.md, AppSpacing.md),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(child: field('Min', min, steps.where((v) => max == null || v < max!).toList(), (v) => min = v)),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(child: field('Max', max, steps.where((v) => min == null || v > min!).toList(), (v) => max = v)),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                Row(
                  children: [
                    TextButton(
                      onPressed: () {
                        min = null;
                        max = null;
                        Navigator.of(ctx).pop(true);
                      },
                      child: const Text('Clear'),
                    ),
                    const Spacer(),
                    AppButton(label: 'Apply', onPressed: () => Navigator.of(ctx).pop(true)),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
    if (applied == true && mounted) {
      setState(() {
        _selectedMinPrice = min?.toDouble();
        _selectedMaxPrice = max?.toDouble();
        _selectedBudgetLabel = budgetLabelFor(min, max, rent: rent);
      });
    }
  }

  Future<void> _pickHeroPropertyType() async {
    final selected = await showAppBottomSheet<List<String?>>(
      context: context,
      title: 'Property type',
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.only(bottom: AppSpacing.md),
        children: [
          ListTile(
            title: Text('Any type', style: AppTextStyles.body.copyWith(color: AppColors.textPrimary)),
            trailing: _heroPropertyType == null ? const Icon(Icons.check, color: AppColors.primary) : null,
            onTap: () => Navigator.of(ctx).pop(<String?>[null]),
          ),
          for (final section in kPropertyTypeSections) ...[
            Padding(padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md), child: PropertyTypeHeading(section.$1)),
            for (final t in section.$2)
              ListTile(
                title: Text(t.$1, style: AppTextStyles.body.copyWith(color: AppColors.textPrimary)),
                trailing: _heroPropertyType == t.$2 ? const Icon(Icons.check, color: AppColors.primary) : null,
                onTap: () => Navigator.of(ctx).pop(<String?>[t.$2]),
              ),
          ],
        ],
      ),
    );
    if (selected != null && mounted) setState(() { _heroPropertyType = selected.first; });
  }

  Future<void> _pickHeroBhk() async {
    final bhks = [
      {'label': 'Any BHK', 'value': null},
      {'label': '1 BHK', 'value': 1},
      {'label': '2 BHK', 'value': 2},
      {'label': '3 BHK', 'value': 3},
      {'label': '4 BHK', 'value': 4},
      {'label': '5 BHK', 'value': 5},
      {'label': '6+ BHK', 'value': 6},
    ];

    final selected = await showAppBottomSheet<Map<String, dynamic>>(
      context: context,
      title: 'Select BHK',
      builder: (ctx) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.only(bottom: AppSpacing.md),
        children: [
          for (final b in bhks)
            ListTile(
              title: Text(b['label'] as String, style: AppTextStyles.body.copyWith(color: AppColors.textPrimary)),
              trailing: _selectedBhk == b['value'] ? const Icon(Icons.check, color: AppColors.primary) : null,
              onTap: () => Navigator.of(ctx).pop(b),
            ),
        ],
      ),
    );
    if (selected != null && mounted) {
      setState(() {
        _selectedBhk = selected['value'] as int?;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: RefreshIndicator(
        color: AppColors.primary,
        edgeOffset: MediaQuery.paddingOf(context).top + BrandBar.height,
        onRefresh: () async {
          setState(() { _future = _load(); });
          try {
            await _future;
          } catch (_) {} // shown by the list itself
        },
        child: CustomScrollView(
          slivers: [
            BrandBar(
              actions: [
                IconButton(
                  icon: const Icon(Icons.emoji_events_outlined),
                  tooltip: 'Partner ranking',
                  onPressed: () => context.push(RoutePaths.leaderboard),
                ),
                IconButton(
                  icon: const Icon(Icons.qr_code_scanner_rounded),
                  tooltip: 'Scan a partner QR',
                  onPressed: () => context.push(RoutePaths.qrScanner),
                ),
              ],
            ),
            SliverToBoxAdapter(child: _hero(context)),
            // Sell / Rent Out are for owners: no property list there, only how it works.
            if (_heroTab >= 2)
              SliverToBoxAdapter(child: _ownerSteps(context))
            else ...[
              SliverToBoxAdapter(child: _listings(context)),
              SliverToBoxAdapter(child: _shortcuts(context)),
              SliverToBoxAdapter(child: _categoryGrid(context)),
              SliverToBoxAdapter(child: _ownerCalloutBanner(context)),
              SliverToBoxAdapter(child: FutureBuilder(future: _future, builder: (context, _) => _cityRates(context))),
              SliverToBoxAdapter(
                child: Padding(padding: _pad(context, bottom: AppSpacing.lg), child: const PropertyCalculatorsCard()),
              ),
              SliverToBoxAdapter(child: _cities(context)),
              SliverToBoxAdapter(child: _why(context)),
            ],
            const SliverToBoxAdapter(child: SizedBox(height: AppSpacing.md)),
          ],
        ),
      ),
    );
  }

  /// The night band runs on from the top bar and ends behind the search card.
  Widget _hero(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    return Stack(
      children: [
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          height: 220 * textScale,
          child: const ClipRRect(
            borderRadius: BorderRadius.vertical(bottom: Radius.circular(AppRadius.xl)),
            child: BlueprintBackground(flat: true, child: SizedBox.expand()),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(h, AppSpacing.md, h, AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Entrance(
                child: Text.rich(
                  const TextSpan(children: [
                    TextSpan(text: 'Find your '),
                    TextSpan(text: 'Property', style: TextStyle(color: AppColors.primaryNeon)),
                  ]),
                  style: AppTextStyles.display.copyWith(color: AppColors.onNight),
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Entrance(
                child: Text(
                  'Your Dream? Already Listed.',
                  style: AppTextStyles.h3.copyWith(color: AppColors.primaryNeon),
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Entrance(
                child: Text(
                  'Rent, buy, sell or rent out with a verified partner near you.',
                  style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted),
                ),
              ),
              const SizedBox(height: AppSpacing.s20),
              Entrance(child: _heroCard()),
            ],
          ),
        ),
      ],
    );
  }

  void _selectTab(int i) {
    if (i == _heroTab) return;
    setState(() {
      // Rent is per month, Buy is Lac/Cr, so a budget picked on one makes no sense on the other.
      if ((_heroTab == 0) != (i == 0)) {
        _selectedBudgetLabel = null;
        _selectedMinPrice = null;
        _selectedMaxPrice = null;
      }
      final before = _listingType;
      _heroTab = i;
      if (before != _listingType) _future = _load();
    });
  }

  Widget _heroCard() {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        boxShadow: const [BoxShadow(color: Color(0x240B2A45), blurRadius: 30, offset: Offset(0, 14))],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpacing.s12),
            child: SlideToggle(labels: const ['Rent', 'Buy', 'Sell', 'Rent Out'], index: _heroTab, onChanged: _selectTab),
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 320),
            curve: Curves.easeOutCubic,
            alignment: Alignment.topCenter,
            child: _heroTab >= 2 ? _ownerTabCard() : _searchForm(),
          ),
        ],
      ),
    );
  }

  /// Rent / Buy: place, type, budget, BHK, then Search.
  Widget _searchForm() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpacing.s12, 0, AppSpacing.s12, AppSpacing.xs),
      child: Column(
        children: [
          TextField(
            controller: _heroSearchController,
            textInputAction: TextInputAction.search,
            onChanged: (_) => setState(() {}), // shows or hides the clear button
            onSubmitted: (_) => _executeHeroSearch(),
            style: AppTextStyles.bodyBold,
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.location_on_outlined, color: AppColors.primary),
              hintText: propertyTypeHasProject(_heroPropertyType) ? 'Project, city or locality' : 'City or locality',
              suffixIcon: _heroSearchController.text.isEmpty
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.close_rounded, size: 20),
                      tooltip: 'Clear',
                      onPressed: () => setState(_heroSearchController.clear),
                    ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              _filterBox(
                icon: Icons.apartment_rounded,
                label: _heroPropertyType == null ? 'Type' : kPropertyTypeOptions.firstWhere((t) => t.$2 == _heroPropertyType).$1,
                active: _heroPropertyType != null,
                onTap: _pickHeroPropertyType,
              ),
              const SizedBox(width: AppSpacing.sm),
              _filterBox(
                icon: Icons.currency_rupee_rounded,
                label: _selectedBudgetLabel ?? 'Budget',
                active: _selectedBudgetLabel != null,
                onTap: _pickHeroBudget,
              ),
              if (propertyTypeHasBhk(_heroPropertyType)) ...[
                const SizedBox(width: AppSpacing.sm),
                _filterBox(
                  icon: Icons.bed_rounded,
                  label: _selectedBhk != null ? '$_selectedBhk BHK' : 'BHK',
                  active: _selectedBhk != null,
                  onTap: _pickHeroBhk,
                ),
              ],
            ],
          ),
          if (_heroTab == 1 && propertyTypeHasStatus(_heroPropertyType)) ...[
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: [
                _filterBox(
                  icon: Icons.event_available_outlined,
                  label: propertyStatusLabel(_heroStatus) ?? 'Property status',
                  active: _heroStatus != null,
                  onTap: _pickHeroStatus,
                ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.s12),
          AppButton(label: 'Search', icon: Icons.search_rounded, expand: true, onPressed: _executeHeroSearch),
          TextButton(
            onPressed: () => context.push(
              '${RoutePaths.buyerDispatch}?purpose=${_heroTab == 0 ? 'RENT' : 'BUY'}${_heroPropertyType != null ? '&propertyType=$_heroPropertyType' : ''}${_selectedMinPrice != null ? '&min=${_selectedMinPrice!.round()}' : ''}${_selectedMaxPrice != null ? '&max=${_selectedMaxPrice!.round()}' : ''}',
            ),
            child: Text(_heroTab == 0 ? 'Post my rent requirement' : 'Post my buy requirement'),
          ),
        ],
      ),
    );
  }

  Widget _filterBox({required IconData icon, required String label, required bool active, required VoidCallback onTap}) {
    return Expanded(
      child: Material(
        color: active ? AppColors.primaryLight : AppColors.background,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.md),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: AppSpacing.s12),
            child: Row(
              children: [
                Icon(icon, size: 16, color: active ? AppColors.primaryDark : AppColors.textMuted),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.caption.copyWith(
                      color: active ? AppColors.primaryDark : AppColors.textSecondary,
                      fontWeight: active ? FontWeight.w700 : FontWeight.w600,
                    ),
                  ),
                ),
                const Icon(Icons.expand_more, size: 18, color: AppColors.textMuted),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Sell / Rent Out: where and what kind of property, then ONE button. It asks for the owner's name and number (OTP),
  /// then the buzzer rings nearby partners with all of this.
  Widget _ownerTabCard() {
    final sell = _heroTab == 2;
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(sell ? 'Want to sell your property?' : 'Want to rent out your property?', style: AppTextStyles.h3),
          const SizedBox(height: AppSpacing.xs),
          Text(
            'Tell us where it is and what it is. A verified partner near you visits, adds all the details and lists it for you. You pay only after your property is verified.',
            style: AppTextStyles.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          PropertyTypeField(value: _ownerPropertyType, onChanged: (v) => setState(() { _ownerPropertyType = v; })),
          const SizedBox(height: AppSpacing.sm),
          if (_ownerPropertyType == 'BUSINESS_SETUP') ...[
            TextField(
              controller: _ownerBusiness,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Business type', hintText: kBusinessTypeHint),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          PlaceField(
            controller: _ownerLocality,
            pick: _ownerPlace,
            city: _ownerCity,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Sector / Area / Village', hintText: 'e.g. Sector 62'),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _ownerCity, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'City', prefixIcon: Icon(Icons.place))),
          const SizedBox(height: AppSpacing.sm),
          if (propertyTypeUsesAreaConverter(_ownerPropertyType)) ...[
            // Any Indian unit; it fills the sq ft (or bigha for land) the next screen already reads.
            AreaConverter(
              key: ValueKey('owner-area-$_ownerPropertyType'),
              label: _ownerPropertyType == 'LAND' ? 'Land area' : 'Total area',
              initialUnit: _ownerPropertyType == 'LAND' ? 'BIGHA_UP' : 'SQFT',
              onChanged: (value, unit, sqft) {
                if (_ownerPropertyType == 'LAND') {
                  _ownerLand.text = sqft == null ? '' : areaPlain(areaInUnit(sqft, 'BIGHA_UP'));
                  _ownerLandUnit = 'Bigha';
                } else {
                  _ownerArea.text = sqft == null ? '' : sqft.round().toString();
                }
              },
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          if (propertyTypeHasSqftGaj(_ownerPropertyType)) ...[
            GajConverter(controller: _ownerArea, sqftLabel: 'Area in Sq ft', gajLabel: 'Area in Gaj'),
            const SizedBox(height: AppSpacing.sm),
          ],
          AreaRate(
            price: _ownerPrice,
            area: _ownerArea,
            perMonth: !sell,
            sqft: () => _ownerPropertyType == 'LAND'
                ? (sqftOfArea(_ownerLand.text, _ownerLandUnit == 'Acre' ? 'ACRE' : 'BIGHA_UP') ?? 0)
                : num.tryParse(_ownerArea.text) ?? 0,
          ),
          if (sell && propertyTypeHasStatus(_ownerPropertyType)) ...[
            DropdownButtonFormField<String?>(
              key: ValueKey('owner-status-$_ownerPropertyType'),
              initialValue: _ownerStatus,
              isExpanded: true,
              borderRadius: BorderRadius.circular(AppRadius.md),
              decoration: const InputDecoration(labelText: 'Property status'),
              items: [
                const DropdownMenuItem(value: null, child: Text('Select')),
                for (final o in kPropertyStatusOptions) DropdownMenuItem(value: o.$2, child: Text(o.$1)),
              ],
              onChanged: (v) => setState(() { _ownerStatus = v; }),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          Row(
            children: [
              if (propertyTypeHasBhk(_ownerPropertyType)) ...[
                Expanded(
                  child: DropdownButtonFormField<int?>(
                    initialValue: _ownerBhk,
                    isExpanded: true,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    decoration: const InputDecoration(labelText: 'BHK'),
                    items: const [
                      DropdownMenuItem(value: null, child: Text('Select')),
                      DropdownMenuItem(value: 1, child: Text('1 BHK')),
                      DropdownMenuItem(value: 2, child: Text('2 BHK')),
                      DropdownMenuItem(value: 3, child: Text('3 BHK')),
                      DropdownMenuItem(value: 4, child: Text('4 BHK')),
                      DropdownMenuItem(value: 5, child: Text('5 BHK')),
                      DropdownMenuItem(value: 6, child: Text('6+ BHK')),
                    ],
                    onChanged: (v) => setState(() { _ownerBhk = v; }),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
              ],
              if (propertyTypeHasArea(_ownerPropertyType) && !propertyTypeShowsGaj(_ownerPropertyType) && !propertyTypeUsesAreaConverter(_ownerPropertyType) && !propertyTypeHasSqftGaj(_ownerPropertyType)) ...[
                Expanded(
                  child: TextField(
                    controller: _ownerArea,
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(8)],
                    decoration: const InputDecoration(labelText: 'Size', suffixText: 'sq ft'),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
              ],
              Expanded(
                child: TextField(
                  controller: _ownerPrice,
                  onChanged: (_) => setState(() {}), // keeps the lakh / crore line below up to date
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                  decoration: InputDecoration(labelText: sell ? 'Expected price' : 'Expected rent / month', prefixText: '₹ '),
                ),
              ),
            ],
          ),
          if (_ownerPrice.text.isNotEmpty && (int.tryParse(_ownerPrice.text) ?? 0) > 0)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.sm),
              child: Text(
                '${Formatters.price(int.parse(_ownerPrice.text))} = ${amountInWords(int.parse(_ownerPrice.text))}${sell ? '' : ' per month'}',
                style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark),
              ),
            ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            label: sell ? 'Start selling' : 'Start renting out',
            icon: Icons.add_home_work_rounded,
            expand: true,
            onPressed: () {
              if (_ownerCity.text.trim().isEmpty || _ownerPropertyType == null) {
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Please enter the property location and choose the property type.')));
                return;
              }
              final q = <String, String>{
                'purpose': sell ? 'SELL' : 'RENT',
                'city': _ownerCity.text.trim(),
                if (_ownerLocality.text.trim().isNotEmpty) 'locality': _ownerLocality.text.trim(),
                'point': ?_ownerPlace.point,
                'propertyType': _ownerPropertyType!,
                if (_ownerPropertyType == 'BUSINESS_SETUP' && _ownerBusiness.text.trim().isNotEmpty) 'business': _ownerBusiness.text.trim(),
                if (propertyTypeHasBhk(_ownerPropertyType) && _ownerBhk != null) 'bhk': '$_ownerBhk',
                if (_ownerPrice.text.isNotEmpty) 'price': _ownerPrice.text,
                if ((propertyTypeHasArea(_ownerPropertyType) || propertyTypeHasSqftGaj(_ownerPropertyType)) && _ownerArea.text.isNotEmpty) 'area': _ownerArea.text,
                if (_ownerPropertyType == 'LAND' && _ownerLand.text.isNotEmpty) 'land': '${_ownerLand.text} $_ownerLandUnit',
                if (sell && propertyTypeHasStatus(_ownerPropertyType) && _ownerStatus != null) 'propertyStatus': _ownerStatus!,
              };
              context.push('${RoutePaths.ownerStart}?${Uri(queryParameters: q).query}');
            },
          ),
        ],
      ),
    );
  }

  /// How selling / renting out works, step by step.
  Widget _ownerSteps(BuildContext context) {
    final sell = _heroTab == 2;
    final steps = <(IconData, String, String)>[
      (Icons.place, 'Tell us about your property', 'Choose the property type, enter where it is above, then tap Start.'),
      (Icons.lock_outline, 'Verify your number', 'Give your name and mobile number and confirm the OTP.'),
      (Icons.notifications_active_outlined, 'A nearby partner is called', 'Verified partners within 5, 10, 15 km and then all partners are alerted until one accepts.'),
      (Icons.apartment_rounded, 'The partner visits', 'They add all the details and photos. You do not fill any long form.'),
      (Icons.verified, 'You confirm with an OTP', 'Check the details and share the OTP with the partner to verify them.'),
      (
        Icons.payments_outlined,
        sell ? 'Pay and we list it' : 'Pay and go live',
        sell ? 'Pay after verification. Our team checks everything and lists your property.' : 'Pay after verification. Your property goes live for tenants.',
      ),
    ];

    return Padding(
      padding: _pad(context),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(sell ? 'How selling works' : 'How renting out works', style: AppTextStyles.h2),
          const SizedBox(height: AppSpacing.md),
          for (var i = 0; i < steps.length; i++)
            IntrinsicHeight(
              key: ValueKey('step-$_heroTab-$i'),
              child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Number bubble with a line running down to the next step.
                    Column(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          alignment: Alignment.center,
                          decoration: const BoxDecoration(color: AppColors.night, shape: BoxShape.circle),
                          child: Text('${i + 1}', style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryNeon)),
                        ),
                        if (i < steps.length - 1) Expanded(child: Container(width: 2, color: AppColors.border)),
                      ],
                    ),
                    const SizedBox(width: AppSpacing.s12),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.s12),
                        child: AppCard(
                          padding: const EdgeInsets.all(AppSpacing.s12),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(steps[i].$1, size: 24, color: AppColors.primary),
                              const SizedBox(width: AppSpacing.s12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(steps[i].$2, style: AppTextStyles.bodyBold),
                                    const SizedBox(height: 2),
                                    Text(steps[i].$3, style: AppTextStyles.caption),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
        ],
      ),
    );
  }

  /// Section title with an optional link at its end.
  Widget _head(BuildContext context, String title, {String? note, String? link, VoidCallback? onLink}) => Padding(
        padding: _pad(context, bottom: AppSpacing.s12),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: AppTextStyles.h2),
                  if (note != null) Text(note, style: AppTextStyles.caption),
                ],
              ),
            ),
            if (link != null)
              InkWell(
                borderRadius: BorderRadius.circular(AppRadius.sm),
                onTap: onLink,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs, vertical: AppSpacing.sm),
                  child: Text(link, style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w700)),
                ),
              ),
          ],
        ),
      );

  Widget _listings(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _head(
          context,
          _listingType == 'RENT' ? 'Homes for rent' : 'Homes for sale',
          link: 'View all',
          onLink: () => _goSearch(listingType: _listingType),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: EdgeInsets.symmetric(horizontal: h),
          child: Row(
            children: [
              for (var i = 0; i < _chipLabels.length; i++)
                Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.sm),
                  child: AppChip(
                    label: _chipLabels[i],
                    selected: i == _activeChip,
                    onTap: () => setState(() {
                      _activeChip = i;
                      _future = _load();
                    }),
                  ),
                ),
            ],
          ),
        ),
        _rail(context),
      ],
    );
  }

  /// The homes side by side; the next one peeks in from the edge.
  Widget _rail(BuildContext context) {
    final screen = MediaQuery.sizeOf(context).width;
    final h = AppSpacing.screenPadding(screen);
    final width = (screen * 0.8).clamp(240.0, 340.0);
    // Room for the card's shadow, which a scrolling row would cut off.
    const above = AppSpacing.md, below = AppSpacing.lg;
    final height = listingCardExtent(context, width) + above + below;

    Widget row(int count, Widget Function(int i) item) => SizedBox(
          height: height,
          child: ListView.separated(
            key: ValueKey('$_listingType-$_activeChip'),
            scrollDirection: Axis.horizontal,
            padding: EdgeInsets.fromLTRB(h, above, h, below),
            itemCount: count,
            separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.s12),
            itemBuilder: (_, i) => SizedBox(width: width, child: item(i)),
          ),
        );

    return FutureBuilder<List<PublicListingSummary>>(
      future: _future,
      builder: (context, snapshot) {
        final done = snapshot.connectionState == ConnectionState.done;
        final listings = done ? snapshot.data ?? _lastSeen : _lastSeen;
        if (listings == null) {
          if (!done) return row(2, (_) => const ListingCardSkeleton());
          final message = snapshot.error is ApiException ? errorMessageFor(snapshot.error as ApiException) : 'Something went wrong.';
          return ErrorView(message: message, onRetry: () => setState(() { _future = _load(); }));
        }
        if (listings.isEmpty) return const EmptyState(message: 'Nothing here yet. Try another filter.');
        // Homes with a photo first: an empty picture box makes a poor first card.
        final shown = [
          ...listings.where((l) => l.images.isNotEmpty),
          ...listings.where((l) => l.images.isEmpty),
        ].take(8).toList();
        return row(shown.length, (i) {
          final l = shown[i];
          final tag = 'home-${l.id}';
          return ListingCard(
            listing: l,
            photoTag: tag,
            isFavorite: _favorites.contains(l.id),
            onFavorite: () => setState(() => _favorites.contains(l.id) ? _favorites.remove(l.id) : _favorites.add(l.id)),
            onTap: () => context.push(RoutePaths.listingDetailPath(l.slug), extra: (tag: tag, url: l.coverImageUrl)),
          );
        });
      },
    );
  }

  Widget _shortcuts(BuildContext context) => Padding(
        padding: _pad(context, bottom: AppSpacing.lg),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: _shortcut(Icons.qr_code_scanner_rounded, 'Scan partner QR', 'See their shop and homes', () => context.push(RoutePaths.qrScanner)),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: _shortcut(Icons.emoji_events_outlined, 'Partner ranking', 'Top partners this week', () => context.push(RoutePaths.leaderboard)),
              ),
            ],
          ),
        ),
      );

  Widget _shortcut(IconData icon, String title, String note, VoidCallback onTap) => AppCard(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: AppColors.primary, size: 26),
            const SizedBox(height: AppSpacing.sm),
            Text(title, style: AppTextStyles.bodyBold),
            Text(note, style: AppTextStyles.small),
          ],
        ),
      );

  Widget _categoryGrid(BuildContext context) {
    const categories = <(String, String, IconData)>[
      ('Apartments', 'APARTMENT', Icons.apartment_rounded),
      ('Villas', 'VILLA', Icons.villa_rounded),
      ('Shops', 'SHOP', Icons.storefront_rounded),
      ('Plots & land', 'PLOT', Icons.landscape_rounded),
      ('Builder floors', 'BUILDER_FLOOR', Icons.layers_rounded),
      ('Offices', 'OFFICE', Icons.business_center_rounded),
    ];
    return Column(
      children: [
        _head(context, 'Property types', link: 'All types', onLink: () => _goSearch()),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          padding: _pad(context, bottom: AppSpacing.lg),
          itemCount: categories.length,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 3,
            crossAxisSpacing: AppSpacing.s12,
            mainAxisSpacing: AppSpacing.s12,
            mainAxisExtent: 80 + 20 * MediaQuery.textScalerOf(context).scale(1),
          ),
          itemBuilder: (context, i) {
            final (title, type, icon) = categories[i];
            return AppCard(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
              onTap: () => _goSearch(propertyType: type),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
                    child: Icon(icon, size: 24, color: AppColors.primaryDark),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  Widget _ownerCalloutBanner(BuildContext context) {
    return Padding(
      padding: _pad(context, bottom: AppSpacing.lg),
      child: NightPanel(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Own a property?', style: AppTextStyles.h1.copyWith(color: AppColors.onNight)),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'List it for ₹249 for 30 days, with zero brokerage. A verified partner checks it on site and it goes live with a Verified badge.',
              style: AppTextStyles.body.copyWith(color: AppColors.onNightMuted),
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'List your property', icon: Icons.add_home_work_rounded, onPressed: () => context.push(RoutePaths.ownerStart)),
          ],
        ),
      ),
    );
  }

  /// Average asking prices, worked out from the homes on sale here. Hidden while there are too few.
  Widget _cityRates(BuildContext context) {
    final rates = cityRates(PublicListingsService.lastSeen(listingType: 'SALE') ?? const []);
    if (rates.isEmpty) return const SizedBox.shrink();
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _head(context, 'Price per sq ft', note: 'Average asking price of homes on ${AppBrand.name}'),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: EdgeInsets.symmetric(horizontal: h),
            clipBehavior: Clip.none,
            child: Row(
              children: [
                for (final r in rates)
                  Padding(
                    padding: const EdgeInsets.only(right: AppSpacing.s12),
                    child: SizedBox(
                      width: 156,
                      child: AppCard(
                        onTap: () => _goSearch(city: r.city, listingType: 'SALE'),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(r.city, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppTextStyles.bodyBold),
                            const SizedBox(height: AppSpacing.xs),
                            FittedBox(fit: BoxFit.scaleDown, child: Text(Formatters.price(r.rate), style: AppTextStyles.price)),
                            Text('from ${r.homes} homes', style: AppTextStyles.small),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _cities(BuildContext context) {
    const cities = <(String, IconData)>[
      ('Delhi NCR', Icons.location_city_rounded),
      ('Mumbai', Icons.apartment_rounded),
      ('Bengaluru', Icons.domain_rounded),
      ('Gurugram', Icons.business_rounded),
      ('Pune', Icons.holiday_village_rounded),
      ('Hyderabad', Icons.corporate_fare_rounded),
      ('Noida', Icons.location_city_outlined),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _head(context, 'Search by city'),
        Padding(
          padding: _pad(context, bottom: AppSpacing.lg),
          child: Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: [
              for (final (name, icon) in cities) AppChip(label: name, icon: icon, onTap: () => _goSearch(city: name)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _why(BuildContext context) {
    const points = <(IconData, String, String)>[
      (Icons.verified_user_rounded, 'Partners we check', 'The Verified badge means our team approved that partner.'),
      (Icons.price_check_rounded, 'Prices up front', 'One small, fixed fee. You see it before you pay.'),
      (Icons.support_agent_rounded, 'A real person near you', 'Press the buzzer: the listing partner is rung first, then others nearby.'),
      (Icons.play_circle_filled_rounded, 'Video tours', 'Walk through the home first, where the partner has added a video.'),
    ];
    return Padding(
      padding: _pad(context),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Why ${AppBrand.name}', style: AppTextStyles.h2),
            for (final (icon, title, note) in points)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.md),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(icon, size: 24, color: AppColors.primary),
                    const SizedBox(width: AppSpacing.s12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(title, style: AppTextStyles.bodyBold),
                          Text(note, style: AppTextStyles.caption),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
