import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/core/network/api_client.dart';
import 'package:bayaestate_app/core/theme/app_spacing.dart';
import 'package:bayaestate_app/core/theme/app_theme.dart';
import 'package:bayaestate_app/core/widgets/app_button.dart';
import 'package:bayaestate_app/core/widgets/app_chip.dart';
import 'package:bayaestate_app/core/widgets/empty_state.dart';
import 'package:bayaestate_app/core/widgets/error_view.dart';
import 'package:bayaestate_app/core/widgets/form_section.dart';
import 'package:bayaestate_app/core/widgets/nav_dock.dart';
import 'package:bayaestate_app/core/widgets/search_pill_field.dart';
import 'package:bayaestate_app/core/widgets/skeleton.dart';
import 'package:bayaestate_app/core/widgets/status_badge.dart';
import 'package:bayaestate_app/features/agent/buzzer/buzz_request_sheet.dart';
import 'package:bayaestate_app/features/consumer/home/home_screen.dart';
import 'package:bayaestate_app/features/consumer/search/widgets/listing_card.dart';
import 'package:bayaestate_app/models/public_listing.dart';

/// Layout QA: renders the shared components at phone / large-phone / tablet widths and with
/// enlarged system text, and fails on any RenderFlex overflow or build exception.
const _sizes = <String, Size>{
  'phone 360x640': Size(360, 640),
  'large phone 412x915': Size(412, 915),
  'tablet 800x1280': Size(800, 1280),
};
// Inter is ~7% wider than the Roboto stand-in used below, so 1.07 is the realistic "normal" size
// and 1.4 is a user who has enlarged system text by 30%.
const _textScales = [1.07, 1.4];

final _listing = PublicListingSummary(
  id: '1',
  slug: 'spacious-3-bhk-apartment-with-a-very-long-title-in-a-gated-society',
  title: 'Spacious 3 BHK apartment with a very long title in a gated society',
  description: 'desc',
  listingType: 'SALE',
  propertyType: 'APARTMENT',
  bedrooms: 3,
  bathrooms: 3,
  areaSqft: 1850,
  price: 125000000,
  images: const [],
  city: 'Bengaluru',
  locality: 'Whitefield Main Road, near the Metro Station',
  createdAt: DateTime(2026, 11, 1),
  agreementExpiryDate: DateTime.now().add(const Duration(days: 10)),
  agentVerified: true,
);

void main() {
  setUpAll(() async {
    // Widget tests have no real fonts (everything would render in the wide "Ahem" box font and
    // overflow). Register Roboto from the Flutter SDK under the family names google_fonts uses for Inter.
    final fonts =
        '${Platform.environment['FLUTTER_ROOT']}/bin/cache/artifacts/material_fonts';
    Future<ByteData> load(String f) async =>
        ByteData.sublistView(await File('$fonts/$f').readAsBytes());
    final regular = await load('roboto-regular.ttf');
    final medium = await load('roboto-medium.ttf');
    final bold = await load('roboto-bold.ttf');
    for (final e in {
      'Inter_regular': regular,
      'Inter_500': medium,
      'Inter_600': medium,
      'Inter_700': bold,
      'Inter_800': bold,
      'Inter_900': bold,
    }.entries) {
      final loader = FontLoader(e.key)..addFont(Future.value(e.value));
      await loader.load();
    }
    ApiClient.instance.dio = Dio(BaseOptions(baseUrl: 'http://localhost:1'));
  });

  void layoutTest(
    String name,
    Widget Function(Size size) build, {
    bool scroll = true,
  }) {
    for (final entry in _sizes.entries) {
      for (final scale in _textScales) {
        testWidgets('$name @ ${entry.key}, text x$scale', (tester) async {
          final errors = <FlutterErrorDetails>[];
          final previous = FlutterError.onError;
          FlutterError.onError = (d) {
            errors.add(d);
            previous?.call(d);
          };
          addTearDown(() => FlutterError.onError = previous);
          tester.view.physicalSize = entry.value;
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.reset);
          await tester.pumpWidget(
            MediaQuery(
              data: MediaQueryData(
                size: entry.value,
                textScaler: TextScaler.linear(scale),
              ),
              child: MaterialApp(
                theme: AppTheme.light,
                debugShowCheckedModeBanner: false,
                home: Scaffold(
                  body: scroll
                      ? SingleChildScrollView(child: build(entry.value))
                      : build(entry.value),
                ),
              ),
            ),
          );
          await tester.pump(const Duration(seconds: 2));
          tester.takeException();
          if (errors.isNotEmpty) {
            final first = errors.first;
            final lines = first
                .toString()
                .split('\n')
                .where(
                  (l) =>
                      l.contains('overflowed') ||
                      l.contains('file://') ||
                      l.contains('creator'),
                )
                .take(10);
            fail('layout: ${errors.length} error(s): ${lines.join(' || ')}');
          }
        });
      }
    }
  }

  Widget pad(Widget child) =>
      Padding(padding: const EdgeInsets.all(AppSpacing.screenH), child: child);

  layoutTest(
    'ListingCard (single column)',
    (s) => pad(
      ListingCard(
        listing: _listing,
        showPricePerSqft: true,
        showVerified: true,
        onFavorite: () {},
      ),
    ),
  );

  layoutTest(
    'ListingCard (2-column grid as on Search)',
    (s) => pad(
      Builder(
        builder: (context) => SizedBox(
          height: listingGridExtent(context),
          child: Row(
            children: [
              Expanded(child: ListingCard(listing: _listing)),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: ListingCard(listing: _listing)),
            ],
          ),
        ),
      ),
    ),
  );

  layoutTest(
    'NavDock (3 and 5 tabs)',
    (s) => const Column(
      children: [
        NavDock(
          items: [
            NavDockItem(icon: Icons.home_rounded, label: 'Home'),
            NavDockItem(icon: Icons.search_rounded, label: 'Explore'),
            NavDockItem(icon: Icons.bar_chart_rounded, label: 'Ranking'),
          ],
          currentIndex: 1,
          onTap: _noop,
        ),
        NavDock(
          items: [
            NavDockItem(icon: Icons.home_rounded, label: 'Dashboard'),
            NavDockItem(icon: Icons.list_alt_rounded, label: 'Listings'),
            NavDockItem(icon: Icons.group_rounded, label: 'Buyer leads'),
            NavDockItem(icon: Icons.payments_rounded, label: 'Payouts'),
            NavDockItem(icon: Icons.menu_rounded, label: 'More'),
          ],
          currentIndex: 0,
          onTap: _noop,
        ),
      ],
    ),
  );

  layoutTest(
    'Buttons (full width)',
    (s) => pad(
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AppButton(
            label: 'Unlock full address and contact for ₹100',
            expand: true,
            onPressed: () {},
          ),
          const SizedBox(height: 8),
          AppButton(
            label: 'Rate this channel partner',
            variant: AppButtonVariant.secondary,
            expand: true,
            onPressed: () {},
          ),
          const SizedBox(height: 8),
          const AppButton(label: 'Disabled', expand: true),
          const SizedBox(height: 8),
          AppButton(
            label: 'Loading',
            loading: true,
            expand: true,
            onPressed: () {},
          ),
        ],
      ),
    ),
  );

  layoutTest(
    'Buttons (side by side)',
    (s) => pad(
      Row(
        children: [
          Expanded(
            child: AppButton(
              label: 'Share Cart',
              variant: AppButtonVariant.secondary,
              icon: Icons.share_outlined,
              onPressed: () {},
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: AppButton(
              label: 'Send to Agent',
              icon: Icons.send_outlined,
              onPressed: () {},
            ),
          ),
        ],
      ),
    ),
  );

  layoutTest(
    'Badges',
    (s) => pad(
      const Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          StatusBadge(label: 'For Sale', kind: BadgeKind.sale),
          StatusBadge(label: 'For Rent', kind: BadgeKind.rent),
          StatusBadge(label: 'Featured', kind: BadgeKind.featured),
          StatusBadge(label: 'APPROVED', kind: BadgeKind.success),
          StatusBadge(label: 'PENDING', kind: BadgeKind.warning),
          StatusBadge(label: 'REJECTED', kind: BadgeKind.danger),
          StatusBadge(label: 'Closed', kind: BadgeKind.neutral),
        ],
      ),
    ),
  );

  layoutTest(
    'Chips',
    (s) => pad(
      const Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          AppChip(label: 'For Sale', selected: true),
          AppChip(label: 'Verified channel partners'),
          AppChip(label: 'Delhi NCR', icon: Icons.location_city_rounded),
        ],
      ),
    ),
  );

  layoutTest(
    'Form, search bar, empty and error states, skeletons',
    (s) => pad(
      Column(
        children: [
          const SearchPillField(
            hintText: 'Search project, city, locality…',
            onFilterTap: _noopVoid,
          ),
          const SizedBox(height: 16),
          FormSection(
            title: 'A few details',
            subtitle: 'Used to contact you about this property',
            stepNumber: 2,
            children: [
              TextFormField(
                decoration: const InputDecoration(
                  labelText: 'Your phone number',
                  prefixIcon: Icon(Icons.call_outlined),
                ),
              ),
              TextFormField(
                decoration: const InputDecoration(
                  labelText: 'Review (optional)',
                ),
                maxLines: 3,
              ),
            ],
          ),
          const SizedBox(height: 16),
          const SizedBox(
            height: 200,
            child: EmptyState(
              message:
                  'No listings match your search. Try another city or widen the filters.',
            ),
          ),
          const SizedBox(
            height: 200,
            child: ErrorView(
              message: 'Something went wrong while loading.',
              onRetry: _noopVoid,
            ),
          ),
          const ListingCardSkeleton(),
        ],
      ),
    ),
  );

  layoutTest(
    'BuzzRequestSheet (owner request with long details)',
    (s) => BuzzRequestSheet(
      accent: const Color(0xFF1E88FF),
      badge: 'NEW OWNER REQUEST',
      bigValue: '₹45,000',
      bigLabel: 'rent / month',
      title:
          'Spacious 3 BHK apartment with a very long title in a gated society',
      rows: const [
        BuzzRow(
          Icons.place,
          'Whitefield, Bengaluru · 3.4 km from you',
          bold: true,
        ),
        BuzzRow(Icons.apartment, 'APARTMENT · 3 BHK · 1850 sqft'),
        BuzzRow(Icons.photo_library_outlined, '8 photos added'),
        BuzzRow(
          Icons.workspace_premium_outlined,
          'Standard plan · owner has paid',
        ),
      ],
      footnote:
          'Accept, visit the property, check details and photos, then verify with the owner\'s OTP.',
      secondsLeft: 38,
      acceptLabel: 'Accept request',
      moreWaiting: 2,
      onAccept: _noopVoid,
      onSkip: _noopVoid,
    ),
    scroll: false,
  );

  layoutTest(
    'Home screen (hero, search card, categories, EMI, trends, cities)',
    (s) => const SizedBox(height: 4200, child: HomeScreen()),
    scroll: false,
  );
}

void _noop(int _) {}
void _noopVoid() {}
