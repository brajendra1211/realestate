import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/call_whatsapp_row.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/property_code.dart';
import '../../../core/widgets/share_link_sheet.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/agent_owned_listing.dart';
import '../../../services/agent_listings_service.dart';
import '../../../services/agent_work_service.dart' show workError;
import '../../../services/self_listing_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../owner/owner_details_screen.dart';
import '../self_listing/agent_self_listing_screen.dart';

/// One link that opens the chosen listings in this partner's shop, and the message that goes with it.
({String link, String text}) shareListings(List<Map<String, dynamic>> shares) {
  const most = 10; // More would not fit in a WhatsApp link; the page itself shows them all.
  final link = '${shares.first['base']}${shares.map((s) => s['key']).join(',')}';
  final lines = [
    for (final (i, s) in shares.take(most).indexed) '${i + 1}. ${s['line']}',
    if (shares.length > most) 'and ${shares.length - most} more',
  ];
  return (
    link: link,
    text: 'Hello, please have a look at ${shares.length == 1 ? 'this property' : 'these properties'}:\n\n${lines.join('\n')}\n\nPhotos and details: $link',
  );
}

class AgentListingsScreen extends StatefulWidget {
  const AgentListingsScreen({super.key});

  @override
  State<AgentListingsScreen> createState() => _AgentListingsScreenState();
}

class _AgentListingsScreenState extends State<AgentListingsScreen> {
  late final AgentListingsService _service;
  late Future<List<AgentOwnedListing>> _future;
  bool _paying = false;

  /// The listings ticked to send to a customer, by id; null while not choosing.
  Map<String, Map<String, dynamic>>? _picked;

  @override
  void initState() {
    super.initState();
    _service = AgentListingsService(ApiClient.instance.dio);
    _future = _service.getListings();
  }

  BadgeKind _statusKind(String status) => switch (status) {
        'APPROVED' => BadgeKind.success,
        'REJECTED' => BadgeKind.danger,
        _ => BadgeKind.warning,
      };

  void _pick(AgentOwnedListing l) {
    final share = l.share;
    if (share == null) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Only a live property that is not booked can be shared.')));
      return;
    }
    setState(() {
      if (_picked!.remove(l.id) == null) _picked![l.id] = share;
    });
  }

  Widget _shareBar() {
    final picked = _picked!;
    final ready = picked.isEmpty ? null : shareListings(picked.values.toList());
    return Material(
      color: AppColors.surface,
      elevation: 8,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(picked.isEmpty ? 'Tap the properties you want to send' : '${picked.length} selected', textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: AppSpacing.sm),
            Row(children: [
              Expanded(child: AppButton(label: 'WhatsApp', icon: Icons.chat, expand: true, onPressed: ready == null ? null : () => shareOnWhatsApp(context, ready.text))),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: AppButton(
                  label: 'Copy link',
                  icon: Icons.link_rounded,
                  expand: true,
                  variant: AppButtonVariant.secondary,
                  onPressed: ready == null ? null : () => copyLink(context, ready.link),
                ),
              ),
            ]),
          ],
        ),
      ),
    );
  }

  Future<void> _edit(AgentOwnedListing l) async {
    final images = [...(l.raw['images'] as List? ?? [])]..sort((a, b) => ((a['order'] as num?) ?? 0).compareTo((b['order'] as num?) ?? 0));
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(
      builder: (_) => OwnerDetailsScreen(
        token: '',
        listingId: l.id,
        purpose: l.listingType == 'RENT' ? 'RENT' : 'SELL',
        asAgent: true,
        saved: {
          ...l.raw,
          'images': [for (final i in images) i['url']],
          'imageTags': {for (final i in images) if (i['category'] != null && i['category'] != 'OTHER') i['url']: i['category']},
        },
      ),
    ));
    if (saved == true && mounted) setState(() { _future = _service.getListings(); });
  }

  Future<void> _pay(AgentOwnedListing listing) async {
    if (_paying) return;
    setState(() { _paying = true; });
    try {
      final payments = SelfListingService(ApiClient.instance.dio);
      if (!await payForListing(payments, listing.id) || !mounted) return;
      setState(() { _future = _service.getListings(); });
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Paid. Your property is live!')));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e is String ? e : workError(e))));
    } finally {
      if (mounted) setState(() { _paying = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: Text(_picked == null ? 'My Listings' : 'Share properties'),
        actions: [
          IconButton(
            icon: Icon(_picked == null ? Icons.share_outlined : Icons.close),
            tooltip: _picked == null ? 'Share properties' : 'Stop sharing',
            onPressed: () => setState(() { _picked = _picked == null ? {} : null; }),
          ),
        ],
      ),
      bottomNavigationBar: _picked == null ? null : _shareBar(),
      floatingActionButton: _picked != null ? null : FloatingActionButton(
        backgroundColor: AppColors.primary,
        foregroundColor: AppColors.textOnPrimary,
        onPressed: () async {
          await context.push(RoutePaths.agentSelfListings);
          if (mounted) setState(() { _future = _service.getListings(); });
        },
        child: const Icon(Icons.add),
      ),
      body: RefreshIndicator(
        onRefresh: () async => setState(() { _future = _service.getListings(); }),
        child: FutureBuilder<List<AgentOwnedListing>>(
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
                onRetry: () => setState(() { _future = _service.getListings(); }),
              );
            }
            final listings = snapshot.data ?? [];
            if (listings.isEmpty) {
              return const EmptyState(
                message: 'No listings yet. Tap + to add your first one.',
                icon: Icons.home_work_outlined,
              );
            }
            return ListView.separated(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              itemCount: listings.length,
              separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
              itemBuilder: (context, index) {
                final listing = listings[index];
                return AppCard(
                  onTap: () => _picked != null ? _pick(listing) : showListingDetails(context, listing, onEdit: () => _edit(listing)),
                  child: Row(
                    children: [
                      if (_picked case final picked?) ...[
                        Icon(
                          picked.containsKey(listing.id) ? Icons.check_circle : Icons.radio_button_unchecked,
                          color: listing.share == null ? AppColors.border : AppColors.primary,
                          semanticLabel: picked.containsKey(listing.id) ? 'Selected' : 'Not selected',
                        ),
                        const SizedBox(width: AppSpacing.sm),
                      ],
                      ClipRRect(
                        borderRadius: BorderRadius.circular(AppRadius.sm),
                        child: SizedBox(
                          width: 64,
                          height: 64,
                          child: listing.coverImageUrl.isNotEmpty
                              ? CachedNetworkImage(
                                  imageUrl: resolveMediaUrl(listing.coverImageUrl),
                                  fit: BoxFit.cover,
                                  errorWidget: (context, url, error) =>
                                      Container(color: AppColors.primaryLight),
                                )
                              : Container(
                                  color: AppColors.primaryLight,
                                  child: const Icon(Icons.home_outlined,
                                      color: AppColors.textSecondary),
                                ),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              listing.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              Formatters.price(listing.price, perMonth: listing.listingType == 'RENT'),
                              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                    color: AppColors.primary,
                                    fontWeight: FontWeight.w600,
                                  ),
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Wrap(
                              spacing: AppSpacing.sm,
                              runSpacing: AppSpacing.xs,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                StatusBadge(
                                  label: listing.status?.label ?? (listing.unpaid ? 'NOT PAID' : listing.approvalStatus),
                                  kind: listing.status == null ? _statusKind(listing.approvalStatus) : BadgeKind.ofTone(listing.status!.tone),
                                ),
                                Text(
                                  '${listing.unlockCount} unlocks${_picked == null ? ' · tap for all details' : ''}',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                            if (listing.status != null) ...[
                              const SizedBox(height: AppSpacing.xs),
                              Text(listing.status!.reason, style: AppTextStyles.caption),
                            ],
                            if (listing.propertyCode case final code?) ...[const SizedBox(height: AppSpacing.sm), PropertyCode(code)],
                            if (_picked == null && (listing.unpaid || listing.needsRenewal)) ...[
                              const SizedBox(height: AppSpacing.sm),
                              Align(
                                alignment: Alignment.centerLeft,
                                child: OutlinedButton(
                                  onPressed: _paying ? null : () => _pay(listing),
                                  child: Text(listing.unpaid ? 'Pay to go live' : 'Pay & renew'),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}

/// Everything about one of the partner's listings: the property, where it is, the owner and the verification. Below it,
/// always in view: change it, and call or message its owner.
void showListingDetails(BuildContext context, AgentOwnedListing l, {required VoidCallback onEdit}) {
  final r = l.raw;
  String? s(String k) {
    final v = r[k];
    return v == null || '$v'.isEmpty ? null : '$v';
  }

  final req = r['listingRequest'] is Map ? Map<String, dynamic>.from(r['listingRequest'] as Map) : null;
  final rows = <(String, String?)>[
    ('Status', l.status?.label ?? '${l.approvalStatus}${l.isDelisted ? ' · delisted' : ''}'),
    ('Why', l.status?.reason),
    ('Type', '${l.listingType == 'RENT' ? 'Rent' : 'Sale'} · ${l.propertyType.replaceAll('_', ' ').toLowerCase()}'),
    ('Price', Formatters.price(l.price, perMonth: l.listingType == 'RENT')),
    ('Security deposit', s('securityDeposit') == null ? null : Formatters.price(num.parse(s('securityDeposit')!))),
    ('Bedrooms', s('bedrooms')),
    ('Bathrooms', s('bathrooms')),
    ('Area', s('areaSqft') == null ? null : '${s('areaSqft')} sqft'),
    ('Furnishing', s('furnishing')),
    ('Floor', s('floorNumber') == null ? null : '${s('floorNumber')}${s('totalFloors') != null ? ' of ${s('totalFloors')}' : ''}'),
    ('Society', s('societyName')),
    ('Exact address', s('exactAddress')),
    ('Location', [l.locality, l.city].where((e) => e != null && e.isNotEmpty).join(', ')),
    ('Amenities', s('amenities')),
    ('Live until', l.listingExpiresAt == null ? null : '${l.listingExpiresAt!.day}/${l.listingExpiresAt!.month}/${l.listingExpiresAt!.year}'),
    ('Unlocks', '${l.unlockCount}'),
    ('Owner', req == null ? null : '${req['ownerName'] ?? ''} · ${req['ownerPhone'] ?? ''}'),
    ('Verified on site', req == null ? null : (req['status'] == 'SUBMITTED' ? 'Yes, with the owner\'s OTP' : '${req['status']}')),
    ('Owner paid', req == null ? null : '₹${req['amount']}${req['paidAt'] != null ? ' paid' : ' not paid'}'),
  ];
  final description = s('description');
  final ownerPhone = req?['ownerPhone'] as String? ?? '';
  final canEdit = r['canEdit'] == true;
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (ctx) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.8,
      maxChildSize: 0.95,
      builder: (ctx, controller) => Column(children: [
        Expanded(child: ListView(
        controller: controller,
        padding: const EdgeInsets.fromLTRB(AppSpacing.lg, 0, AppSpacing.lg, AppSpacing.xl),
        children: [
          Text(l.title, style: Theme.of(ctx).textTheme.titleLarge),
          if (l.propertyCode case final code?) ...[const SizedBox(height: AppSpacing.sm), PropertyCode(code)],
          const SizedBox(height: AppSpacing.md),
          for (final row in rows)
            if (row.$2 != null && row.$2!.isNotEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 5),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(width: 120, child: Text(row.$1, style: Theme.of(ctx).textTheme.bodySmall?.copyWith(color: AppColors.textMuted))),
                    Expanded(child: Text(row.$2!, style: Theme.of(ctx).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600))),
                  ],
                ),
              ),
          if (description != null) ...[
            const SizedBox(height: AppSpacing.md),
            Text(description, style: Theme.of(ctx).textTheme.bodyMedium),
          ],
        ],
        )),
        if (canEdit || ownerPhone.isNotEmpty)
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.sm, AppSpacing.lg, AppSpacing.sm),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (canEdit)
                    AppButton(
                      label: 'Edit details',
                      icon: Icons.edit_note,
                      expand: true,
                      variant: AppButtonVariant.secondary,
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        onEdit();
                      },
                    ),
                  if (ownerPhone.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.sm),
                    Text('Contact the owner', style: AppTextStyles.caption),
                    const SizedBox(height: AppSpacing.xs),
                    CallWhatsAppRow(phone: ownerPhone, text: s('ownerMessage') ?? ''),
                  ],
                ],
              ),
            ),
          ),
      ]),
    ),
  );
}
