import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/gaj_converter.dart';
import '../../../core/widgets/property_type_field.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_chip.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/skeleton.dart';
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
  final _ownerPrice = TextEditingController();
  final _ownerArea = TextEditingController(); // size in sq ft (plot, office, shop, warehouse)
  final _ownerLand = TextEditingController();
  String _ownerLandUnit = 'Bigha';
  int? _ownerBhk;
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
    _ownerLand.dispose();
    super.dispose();
  }

  /// Rent and Rent Out show rental homes; Buy and Sell show homes for sale.
  String get _listingType => _heroTab == 0 || _heroTab == 3 ? 'RENT' : 'SALE';

  // The server filters by listingType; "Verified", "New this week" and "Hot Deals" are narrowed here.
  Future<List<PublicListingSummary>> _load() async {
    final type = _listingType;
    if (_activeChip == 3) {
      final hot = await _service.getHotDeals();
      return hot.where((l) => l.listingType == type).toList();
    }
    final all = await _service.getListings(listingType: type);
    if (_activeChip == 1) return all.where((l) => l.agentVerified).toList();
    if (_activeChip == 2) {
      final cutoff = DateTime.now().subtract(const Duration(days: 7));
      return all.where((l) => l.createdAt.isAfter(cutoff)).toList();
    }
    return all;
  }

  void _goSearch({
    String? city,
    String? listingType,
    String? propertyType,
    int? bedrooms,
    double? minPrice,
    double? maxPrice,
  }) {
    final params = <String, String>{
      if (city != null && city.isNotEmpty) 'city': city,
      if (listingType != null && listingType.isNotEmpty) 'listingType': listingType,
      if (propertyType != null && propertyType.isNotEmpty) 'propertyType': propertyType,
      if (bedrooms != null) 'bedrooms': bedrooms.toString(),
      if (minPrice != null) 'minPrice': minPrice.toString(),
      if (maxPrice != null) 'maxPrice': maxPrice.toString(),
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
    );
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
          for (final t in kPropertyTypeOptions)
            ListTile(
              title: Text(t.$1, style: AppTextStyles.body.copyWith(color: AppColors.textPrimary)),
              trailing: _heroPropertyType == t.$2 ? const Icon(Icons.check, color: AppColors.primary) : null,
              onTap: () => Navigator.of(ctx).pop(<String?>[t.$2]),
            ),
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
        onRefresh: () async => setState(() { _future = _load(); }),
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(child: _heroWithSearch(context)),
            // Sell / Rent Out are for owners: no property list there, only how it works.
            if (_heroTab >= 2)
              SliverToBoxAdapter(child: _ownerSteps(context))
            else ...[
              SliverToBoxAdapter(child: _sectionHead(context)),
              SliverToBoxAdapter(child: _chips(context)),
              SliverPadding(
                padding: _pad(context, top: AppSpacing.md),
                sliver: SliverToBoxAdapter(child: _listings()),
              ),
              SliverToBoxAdapter(child: _scanQrPromoCard(context)),
              SliverToBoxAdapter(child: _ownerCalloutBanner(context)),
              SliverToBoxAdapter(child: _categoryGrid(context)),
              const SliverToBoxAdapter(child: _HomeEmiCalculatorWidget()),
              SliverToBoxAdapter(child: _priceTrendsWidget(context)),
              SliverToBoxAdapter(child: _topCitiesWidget(context)),
              SliverToBoxAdapter(child: _trustBadgesWidget(context)),
            ],
            const SliverToBoxAdapter(child: SizedBox(height: AppSpacing.xl)),
          ],
        ),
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
            _RiseIn(
              key: ValueKey('step-$_heroTab-$i'),
              delay: Duration(milliseconds: 60 + i * 90),
              child: IntrinsicHeight(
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
                          decoration: const BoxDecoration(gradient: AppColors.gradientPrimary, shape: BoxShape.circle),
                          child: Text('${i + 1}', style: AppTextStyles.bodyBold.copyWith(color: AppColors.textOnPrimary)),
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
            ),
        ],
      ),
    );
  }

  Widget _sectionTitle(String text, {String? subtitle}) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(text, style: AppTextStyles.h2),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(subtitle, style: AppTextStyles.caption),
          ],
        ],
      );

  Widget _scanQrPromoCard(BuildContext context) {
    return Padding(
      padding: _pad(context, bottom: AppSpacing.s12),
      child: AppCard(
        onTap: () => context.push(RoutePaths.qrScanner),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(AppRadius.md)),
              child: const Icon(Icons.qr_code_scanner_rounded, color: AppColors.primary, size: 24),
            ),
            const SizedBox(width: AppSpacing.s12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Scan Channel Partner QR', style: AppTextStyles.bodyBold),
                  const SizedBox(height: 2),
                  Text('See their profile and verified listings', style: AppTextStyles.caption),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            const Icon(Icons.arrow_forward_rounded, color: AppColors.primary, size: 20),
          ],
        ),
      ),
    );
  }

  Widget _heroWithSearch(BuildContext context) {
    final topInset = MediaQuery.paddingOf(context).top;
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    // The blue band sits behind the top of the search card, so the card overlaps it without leaving a gap below.
    return Stack(
      children: [
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          height: topInset + 170 * textScale,
          child: const DecoratedBox(decoration: BoxDecoration(gradient: AppColors.gradientPrimary)),
        ),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _heroStack(context, topInset),
            Padding(
              padding: _pad(context),
              child: _RiseIn(
                delay: const Duration(milliseconds: 340),
                offset: 16,
                child: _heroSearchBar(),
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
        ),
      ],
    );
  }

  Widget _heroStack(BuildContext context, double topInset) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    return Padding(
      padding: EdgeInsets.fromLTRB(h, topInset + AppSpacing.md, h, AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _RiseIn(
            delay: const Duration(milliseconds: 100),
            child: Text.rich(
              TextSpan(
                style: AppTextStyles.display.copyWith(color: AppColors.textOnPrimary),
                children: [
                  TextSpan(text: AppBrand.wordmarkPrefix),
                  TextSpan(text: AppBrand.wordmarkSuffix, style: const TextStyle(color: AppColors.primaryLight)),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          _RiseIn(
            delay: const Duration(milliseconds: 220),
            child: SizedBox(
              width: 260,
              child: Text(
                'Curated, verified listings from channel partners who show up.',
                style: AppTextStyles.body.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.92)),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _filterBox({required IconData icon, required String label, required bool active, required VoidCallback onTap}) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.md),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: AppSpacing.s12 - 2),
          decoration: BoxDecoration(
            color: active ? AppColors.primaryLight : AppColors.background,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: active ? AppColors.primary : AppColors.border),
          ),
          child: Row(
            children: [
              Icon(icon, size: 16, color: active ? AppColors.primary : AppColors.textMuted),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.caption.copyWith(
                    color: active ? AppColors.textPrimary : AppColors.textSecondary,
                    fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                  ),
                ),
              ),
              const Icon(Icons.arrow_drop_down, size: 20, color: AppColors.textMuted),
            ],
          ),
        ),
      ),
    );
  }

  Widget _heroSearchBar() {
    final tabs = ['Rent', 'Buy', 'Sell', 'Rent Out'];
    final ownerTab = _heroTab >= 2;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        border: Border.all(color: AppColors.border),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.s12, AppSpacing.s12, AppSpacing.s12, AppSpacing.xs),
            child: Container(
              height: 44,
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(AppRadius.pill)),
              child: Stack(
                children: [
                  // The highlight slides to the chosen tab.
                  AnimatedAlign(
                    duration: const Duration(milliseconds: 280),
                    curve: Curves.easeOutCubic,
                    alignment: Alignment(-1 + _heroTab * 2 / (tabs.length - 1), 0),
                    child: FractionallySizedBox(
                      widthFactor: 1 / tabs.length,
                      heightFactor: 1,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: AppColors.gradientPrimary,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                      ),
                    ),
                  ),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: List.generate(tabs.length, (i) {
                      final active = _heroTab == i;
                      return Expanded(
                        child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () {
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
                          },
                          child: Center(
                            child: Text(
                              tabs[i],
                              maxLines: 1,
                              style: AppTextStyles.caption.copyWith(
                                color: active ? AppColors.textOnPrimary : AppColors.textSecondary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                      );
                    }),
                  ),
                ],
              ),
            ),
          ),
          if (ownerTab)
            _ownerTabCard()
          else ...[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12 + 2, vertical: AppSpacing.xs),
            child: Row(
              children: [
                const Icon(Icons.location_on_outlined, size: 24, color: AppColors.primary),
                const SizedBox(width: AppSpacing.s12 - 2),
                Expanded(
                  child: TextField(
                    controller: _heroSearchController,
                    textInputAction: TextInputAction.search,
                    style: AppTextStyles.body.copyWith(color: AppColors.textPrimary),
                    decoration: InputDecoration(
                      isDense: true,
                      filled: false,
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: InputBorder.none,
                      contentPadding: const EdgeInsets.symmetric(vertical: AppSpacing.s12),
                      hintText: 'Search city, locality, project…',
                      hintStyle: AppTextStyles.body.copyWith(color: AppColors.textMuted),
                    ),
                    onSubmitted: (_) => _executeHeroSearch(),
                  ),
                ),
                if (_heroSearchController.text.isNotEmpty)
                  InkWell(
                    onTap: () {
                      _heroSearchController.clear();
                      setState(() {});
                    },
                    child: const Icon(Icons.close_rounded, size: 20, color: AppColors.textMuted),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.s12, AppSpacing.xs, AppSpacing.s12, AppSpacing.s12),
            child: Row(
              children: [
                _filterBox(
                  icon: Icons.apartment_rounded,
                  label: _heroPropertyType == null
                      ? 'Type'
                      : kPropertyTypeOptions.firstWhere((t) => t.$2 == _heroPropertyType).$1,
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
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s12),
            child: AppButton(label: 'Search', icon: Icons.search_rounded, expand: true, onPressed: _executeHeroSearch),
          ),
          TextButton(
            onPressed: () => context.push(
              '${RoutePaths.buyerDispatch}?purpose=${_heroTab == 0 ? 'RENT' : 'BUY'}${_heroPropertyType != null ? '&propertyType=$_heroPropertyType' : ''}${_selectedMinPrice != null ? '&min=${_selectedMinPrice!.round()}' : ''}${_selectedMaxPrice != null ? '&max=${_selectedMaxPrice!.round()}' : ''}',
            ),
            child: Text(_heroTab == 0 ? 'Post my Rent requirement' : 'Post my Buy requirement'),
          ),
          const SizedBox(height: AppSpacing.xs),
          ],
        ],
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
          Text(sell ? 'Want to sell your property?' : 'Want to rent out your property?', style: AppTextStyles.bodyBold),
          const SizedBox(height: AppSpacing.xs),
          Text(
            'Tell us where it is and what it is. A verified partner near you visits, adds all the details and lists it for you. You pay only after your property is verified.',
            style: AppTextStyles.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          PropertyTypeField(value: _ownerPropertyType, onChanged: (v) => setState(() { _ownerPropertyType = v; })),
          const SizedBox(height: AppSpacing.sm),
          TextField(
            controller: _ownerLocality,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Sector / Area / Village', hintText: 'e.g. Sector 62'),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _ownerCity, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Property location', hintText: 'e.g. Noida', prefixIcon: Icon(Icons.place))),
          const SizedBox(height: AppSpacing.sm),
          if (_ownerPropertyType == 'LAND') ...[
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ownerLand,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')), LengthLimitingTextInputFormatter(8)],
                    decoration: const InputDecoration(labelText: 'Land size'),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _ownerLandUnit,
                    isExpanded: true,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    decoration: const InputDecoration(labelText: 'Unit'),
                    items: const [DropdownMenuItem(value: 'Bigha', child: Text('Bigha')), DropdownMenuItem(value: 'Acre', child: Text('Acre'))],
                    onChanged: (v) => setState(() { _ownerLandUnit = v!; }),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          if (propertyTypeShowsGaj(_ownerPropertyType)) ...[
            GajConverter(controller: _ownerArea),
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
              if (propertyTypeHasArea(_ownerPropertyType) && !propertyTypeShowsGaj(_ownerPropertyType)) ...[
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
                  decoration: InputDecoration(labelText: sell ? 'Budget (price)' : 'Budget (rent/month)', prefixText: '₹ '),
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
                'propertyType': _ownerPropertyType!,
                if (propertyTypeHasBhk(_ownerPropertyType) && _ownerBhk != null) 'bhk': '$_ownerBhk',
                if (_ownerPrice.text.isNotEmpty) 'price': _ownerPrice.text,
                if (propertyTypeHasArea(_ownerPropertyType) && _ownerArea.text.isNotEmpty) 'area': _ownerArea.text,
                if (_ownerPropertyType == 'LAND' && _ownerLand.text.isNotEmpty) 'land': '${_ownerLand.text} $_ownerLandUnit',
              };
              context.push('${RoutePaths.ownerStart}?${Uri(queryParameters: q).query}');
            },
          ),
        ],
      ),
    );
  }

  Widget _ownerCalloutBanner(BuildContext context) {
    return Padding(
      padding: _pad(context, bottom: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          gradient: AppColors.gradientPrimary,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          boxShadow: AppColors.neonGlow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.textOnPrimary.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                  ),
                  child: Text('ZERO BROKERAGE', style: AppTextStyles.small.copyWith(color: AppColors.textOnPrimary, fontWeight: FontWeight.w800)),
                ),
                const Spacer(),
                const Icon(Icons.verified, size: 20, color: AppColors.textOnPrimary),
              ],
            ),
            const SizedBox(height: AppSpacing.s12 - 2),
            Text('Are you a Property Owner?', style: AppTextStyles.h2.copyWith(color: AppColors.textOnPrimary)),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'List your property from ₹299. A verified partner checks it on site and your listing goes live with a Verified badge.',
              style: AppTextStyles.caption.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.92)),
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'List your property',
              icon: Icons.add_home_work_rounded,
              variant: AppButtonVariant.secondary,
              onPressed: () => context.push(RoutePaths.ownerStart),
            ),
          ],
        ),
      ),
    );
  }

  Widget _categoryGrid(BuildContext context) {
    final categories = [
      {'title': 'Apartments', 'subtitle': 'Flats & High-rise', 'type': 'APARTMENT', 'icon': Icons.apartment_rounded},
      {'title': 'Villas', 'subtitle': 'Luxury & Independent', 'type': 'VILLA', 'icon': Icons.villa_rounded},
      {'title': 'Shops', 'subtitle': 'Shops & Showrooms', 'type': 'SHOP', 'icon': Icons.storefront_rounded},
      {'title': 'Plots & Land', 'subtitle': 'Gated & Open', 'type': 'PLOT', 'icon': Icons.landscape_rounded},
      {'title': 'Builder Floors', 'subtitle': 'Independent Floors', 'type': 'BUILDER_FLOOR', 'icon': Icons.layers_rounded},
      {'title': 'Office Space', 'subtitle': 'Workspaces & Co-work', 'type': 'OFFICE', 'icon': Icons.business_center_rounded},
    ];

    return Padding(
      padding: _pad(context, bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _sectionTitle('Explore Property Types'),
              InkWell(
                onTap: () => _goSearch(),
                child: Text('All Types', style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w600)),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.s12),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: categories.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3,
              crossAxisSpacing: AppSpacing.s12 - 2,
              mainAxisSpacing: AppSpacing.s12 - 2,
              childAspectRatio: 0.9,
            ),
            itemBuilder: (context, index) {
              final cat = categories[index];
              return AppCard(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: AppSpacing.s12 - 2),
                onTap: () => _goSearch(propertyType: cat['type'] as String),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: const BoxDecoration(color: AppColors.primaryLight, shape: BoxShape.circle),
                      child: Icon(cat['icon'] as IconData, size: 24, color: AppColors.primary),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      cat['title'] as String,
                      style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w600),
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      cat['subtitle'] as String,
                      style: AppTextStyles.small.copyWith(color: AppColors.textSecondary),
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _chips(BuildContext context) {
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);
    return SizedBox(
      height: 40,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: EdgeInsets.symmetric(horizontal: h),
        itemCount: _chipLabels.length,
        separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.sm),
        itemBuilder: (context, i) => AppChip(
          label: _chipLabels[i],
          selected: i == _activeChip,
          onTap: () => setState(() {
            _activeChip = i;
            _future = _load();
          }),
        ),
      ),
    );
  }

  Widget _sectionHead(BuildContext context) {
    return Padding(
      padding: _pad(context, bottom: AppSpacing.s12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 250),
            child: Text(
              _listingType == 'RENT' ? 'Homes for rent' : 'Homes for sale',
              key: ValueKey(_listingType),
              style: AppTextStyles.h2,
            ),
          ),
          InkWell(
            onTap: () => _goSearch(listingType: _listingType),
            child: Text('View all', style: AppTextStyles.caption.copyWith(color: AppColors.primaryDark, fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
  }

  Widget _listings() {
    return FutureBuilder<List<PublicListingSummary>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Column(
            children: [
              ListingCardSkeleton(),
              SizedBox(height: AppSpacing.md),
              ListingCardSkeleton(),
            ],
          );
        }
        if (snapshot.hasError) {
          final message = snapshot.error is ApiException ? errorMessageFor(snapshot.error as ApiException) : 'Something went wrong.';
          return ErrorView(message: message, onRetry: () => setState(() { _future = _load(); }));
        }
        final listings = snapshot.data ?? [];
        if (listings.isEmpty) {
          return const EmptyState(message: 'Nothing here yet. Try another filter.');
        }
        // Homes with a photo first: an empty picture box makes a poor first card.
        final ordered = [
          ...listings.where((l) => l.images.isNotEmpty),
          ...listings.where((l) => l.images.isEmpty),
        ];
        final shown = ordered.length > 6 ? ordered.sublist(0, 6) : ordered;
        return Column(
          children: [
            for (var i = 0; i < shown.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.md),
                child: _RiseIn(
                  // A new key per tab/chip replays the entrance animation.
                  key: ValueKey('${shown[i].id}-$_activeChip'),
                  delay: Duration(milliseconds: 60 + i * 90),
                  child: ListingCard(
                    listing: shown[i],
                    showPricePerSqft: true,
                    showVerified: true,
                    isFavorite: _favorites.contains(shown[i].id),
                    onFavorite: () => setState(() {
                      _favorites.contains(shown[i].id) ? _favorites.remove(shown[i].id) : _favorites.add(shown[i].id);
                    }),
                    onTap: () => context.push(RoutePaths.listingDetailPath(shown[i].slug)),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _priceTrendsWidget(BuildContext context) {
    final trends = [
      {'city': 'Delhi NCR', 'rate': '₹8,450', 'change': '+12.4%'},
      {'city': 'Mumbai', 'rate': '₹21,800', 'change': '+8.2%'},
      {'city': 'Bengaluru', 'rate': '₹9,650', 'change': '+14.1%'},
      {'city': 'Gurugram', 'rate': '₹11,200', 'change': '+18.5%'},
      {'city': 'Pune', 'rate': '₹7,900', 'change': '+9.7%'},
    ];
    final h = AppSpacing.screenPadding(MediaQuery.sizeOf(context).width);

    return Padding(
      padding: EdgeInsets.only(top: AppSpacing.s12, bottom: AppSpacing.s20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: EdgeInsets.symmetric(horizontal: h),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _sectionTitle('Market Price Trends', subtitle: 'Average residential rates / sq.ft'),
                const Icon(Icons.trending_up_rounded, color: AppColors.primary, size: 24),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.s12),
          SizedBox(
            height: 108,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: EdgeInsets.symmetric(horizontal: h),
              itemCount: trends.length,
              separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.s12 - 2),
              itemBuilder: (context, i) {
                final t = trends[i];
                return SizedBox(
                  width: 150,
                  child: AppCard(
                    padding: const EdgeInsets.all(AppSpacing.s12),
                    onTap: () => _goSearch(city: t['city']),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                t['city']!,
                                style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w600),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.success.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(AppRadius.sm),
                              ),
                              child: Text(t['change']!, style: AppTextStyles.small.copyWith(color: AppColors.successDark, fontWeight: FontWeight.w700)),
                            ),
                          ],
                        ),
                        Text(t['rate']!, style: AppTextStyles.price),
                        Text('per sq.ft • Explore', style: AppTextStyles.small.copyWith(color: AppColors.primaryDark)),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _topCitiesWidget(BuildContext context) {
    final cities = [
      {'name': 'Delhi NCR', 'icon': Icons.location_city_rounded},
      {'name': 'Mumbai', 'icon': Icons.apartment_rounded},
      {'name': 'Bengaluru', 'icon': Icons.domain_rounded},
      {'name': 'Gurugram', 'icon': Icons.business_rounded},
      {'name': 'Pune', 'icon': Icons.holiday_village_rounded},
      {'name': 'Hyderabad', 'icon': Icons.corporate_fare_rounded},
      {'name': 'Noida', 'icon': Icons.location_city_outlined},
    ];

    return Padding(
      padding: _pad(context, bottom: AppSpacing.s20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _sectionTitle('Top Real Estate Hubs'),
          const SizedBox(height: AppSpacing.s12),
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: [
              for (final c in cities)
                AppChip(
                  label: c['name'] as String,
                  icon: c['icon'] as IconData,
                  onTap: () => _goSearch(city: c['name'] as String),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _trustBadgesWidget(BuildContext context) {
    final badges = [
      {'title': '100% Verified Partners', 'desc': 'All channel partners RERA registered & verified', 'icon': Icons.verified_user_rounded},
      {'title': 'Zero Hidden Charges', 'desc': 'Transparent listings with direct pricing', 'icon': Icons.price_check_rounded},
      {'title': 'Direct Partner Connect', 'desc': 'Direct contact with verified referral partners', 'icon': Icons.support_agent_rounded},
      {'title': 'Curated Video Tours', 'desc': 'Real YouTube & drone walkthrough videos', 'icon': Icons.play_circle_filled_rounded},
    ];

    return Padding(
      padding: _pad(context, bottom: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(gradient: AppColors.gradientSoft, borderRadius: BorderRadius.circular(AppRadius.lg), border: Border.all(color: AppColors.border)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Why ${AppBrand.name}?', style: AppTextStyles.h2),
            const SizedBox(height: AppSpacing.s12),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: badges.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                crossAxisSpacing: AppSpacing.s12 - 2,
                mainAxisSpacing: AppSpacing.s12 - 2,
                childAspectRatio: 1.15,
              ),
              itemBuilder: (context, i) {
                final b = badges[i];
                return Container(
                  padding: const EdgeInsets.all(AppSpacing.s12),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(b['icon'] as IconData, size: 24, color: AppColors.primary),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        b['title'] as String,
                        style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary, fontWeight: FontWeight.w600),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 2),
                      Text(b['desc'] as String, style: AppTextStyles.small.copyWith(color: AppColors.textSecondary), maxLines: 3, overflow: TextOverflow.ellipsis),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeEmiCalculatorWidget extends StatefulWidget {
  const _HomeEmiCalculatorWidget();

  @override
  State<_HomeEmiCalculatorWidget> createState() => _HomeEmiCalculatorWidgetState();
}

class _HomeEmiCalculatorWidgetState extends State<_HomeEmiCalculatorWidget> {
  double _loanAmountLakhs = 50.0; // ₹50 Lakhs
  double _interestRate = 8.5; // 8.5%
  double _tenureYears = 20.0; // 20 years

  Widget _sliderHead(String label, String value) => Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary, fontWeight: FontWeight.w600)),
          Text(value, style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
        ],
      );

  Widget _legend(Color c, String text) => Row(
        children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(color: c, shape: BoxShape.circle)),
          const SizedBox(width: AppSpacing.xs),
          Text(text, style: AppTextStyles.small.copyWith(color: AppColors.textSecondary)),
        ],
      );

  @override
  Widget build(BuildContext context) {
    final principal = _loanAmountLakhs * 100000;
    final r = (_interestRate / 12) / 100;
    final n = _tenureYears * 12;

    double emi = 0;
    if (r > 0 && n > 0) {
      emi = (principal * r * pow(1 + r, n)) / (pow(1 + r, n) - 1);
    }
    final totalAmount = emi * n;
    final totalInterest = totalAmount > principal ? totalAmount - principal : 0.0;
    final principalRatio = totalAmount > 0 ? (principal / totalAmount).clamp(0.05, 0.95) : 0.5;

    return Padding(
      padding: _pad(context, top: AppSpacing.s12, bottom: AppSpacing.s20),
      child: AppCard(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Home Loan EMI Calculator', style: AppTextStyles.h3),
                      const SizedBox(height: 2),
                      Text('Plan your property purchase budget', style: AppTextStyles.caption),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  decoration: const BoxDecoration(color: AppColors.primaryLight, shape: BoxShape.circle),
                  child: const Icon(Icons.calculate_outlined, color: AppColors.primary, size: 24),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(gradient: AppColors.gradientPrimary, borderRadius: BorderRadius.circular(AppRadius.md)),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Monthly EMI', style: AppTextStyles.caption.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.9))),
                      const SizedBox(height: AppSpacing.xs),
                      Text(Formatters.price(emi.round()), style: AppTextStyles.h1.copyWith(color: AppColors.textOnPrimary)),
                    ],
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text('Total Interest', style: AppTextStyles.caption.copyWith(color: AppColors.textOnPrimary.withValues(alpha: 0.9))),
                      const SizedBox(height: 2),
                      Text(Formatters.price(totalInterest.round()), style: AppTextStyles.bodyBold.copyWith(color: AppColors.textOnPrimary)),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            _sliderHead(
              'Loan Amount',
              _loanAmountLakhs >= 100 ? '₹${(_loanAmountLakhs / 100).toStringAsFixed(2)} Cr' : '₹${_loanAmountLakhs.toStringAsFixed(0)} Lac',
            ),
            Slider(
              value: _loanAmountLakhs,
              min: 5.0,
              max: 300.0,
              divisions: 59,
              onChanged: (val) => setState(() { _loanAmountLakhs = val; }),
            ),
            _sliderHead('Interest Rate (p.a.)', '${_interestRate.toStringAsFixed(1)}%'),
            Slider(
              value: _interestRate,
              min: 6.0,
              max: 15.0,
              divisions: 90,
              onChanged: (val) => setState(() { _interestRate = val; }),
            ),
            _sliderHead('Loan Tenure', '${_tenureYears.toStringAsFixed(0)} Years'),
            Slider(
              value: _tenureYears,
              min: 1.0,
              max: 30.0,
              divisions: 29,
              onChanged: (val) => setState(() { _tenureYears = val; }),
            ),
            const SizedBox(height: AppSpacing.xs),
            ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.sm),
              child: SizedBox(
                height: 8,
                child: Row(
                  children: [
                    Expanded(flex: (principalRatio * 100).toInt(), child: Container(color: AppColors.primary)),
                    Expanded(flex: ((1 - principalRatio) * 100).toInt(), child: Container(color: AppColors.primaryLight)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _legend(AppColors.primary, 'Principal (${(principalRatio * 100).toStringAsFixed(0)}%)'),
                _legend(AppColors.primaryLight, 'Interest (${((1 - principalRatio) * 100).toStringAsFixed(0)}%)'),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Fades and rises a child into place after [delay].
class _RiseIn extends StatefulWidget {
  const _RiseIn({super.key, required this.delay, required this.child, this.offset = 10});

  final Duration delay;
  final Widget child;
  final double offset;

  @override
  State<_RiseIn> createState() => _RiseInState();
}

class _RiseInState extends State<_RiseIn> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 700));
  late final Animation<double> _curve = CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);

  @override
  void initState() {
    super.initState();
    Future.delayed(widget.delay, () {
      if (mounted) _controller.forward();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _curve,
      builder: (context, child) => Opacity(
        opacity: _curve.value,
        child: Transform.translate(offset: Offset(0, (1 - _curve.value) * widget.offset), child: child),
      ),
      child: widget.child,
    );
  }
}
