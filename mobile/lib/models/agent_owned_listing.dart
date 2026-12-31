import 'listing_status.dart';
import 'public_listing.dart';

/// Matches an agent's own listing as returned by `GET /api/agent/listings`
/// — same shape as the public marketplace listing, plus moderation status,
/// source, and unlock count (not exposed on the public browse endpoint).
class AgentOwnedListing {
  const AgentOwnedListing({
    required this.id,
    required this.slug,
    required this.title,
    required this.listingType,
    required this.propertyType,
    required this.price,
    required this.approvalStatus,
    required this.source,
    required this.images,
    required this.city,
    this.locality,
    required this.unlockCount,
    required this.listingPlan,
    required this.isDelisted,
    this.listingExpiresAt,
    this.raw = const {},
  });

  final String id;
  final String slug;
  final String title;
  final String listingType;
  final String propertyType;
  final int price;
  final String approvalStatus; // PENDING | APPROVED | REJECTED
  final String source; // AGENT | CUSTOMER_GOLD
  final List<PublicListingImage> images;
  final String city;
  final String? locality;
  final int unlockCount;
  final String listingPlan; // BASIC | GOLD
  final bool isDelisted;
  final DateTime? listingExpiresAt;

  /// The full server row (description, address, rooms, owner, verification...) for the details sheet.
  final Map<String, dynamic> raw;

  String? get propertyCode => (raw['masterProperty'] as Map?)?['masterId'] as String?;

  /// The server's words and link parts to send it to a customer (key, line, base); null while nobody can book it.
  Map<String, dynamic>? get share => raw['share'] is Map ? Map<String, dynamic>.from(raw['share'] as Map) : null;

  /// Why it is live or not, and what to do; null from a server that does not send it yet.
  ListingStatus? get status => ListingStatus.fromJson(raw['statusInfo']);

  /// The partner's own new listing: hidden until its plan is paid.
  bool get unpaid => raw['selfListed'] == true && approvalStatus == 'PENDING';

  /// The server decides (a listing our team has hidden cannot be renewed). Without its answer: ended, or ends within 7 days.
  bool get needsRenewal => raw.containsKey('due')
      ? raw['due'] == 'RENEWAL'
      : approvalStatus == 'APPROVED' &&
          (isDelisted ||
              (listingExpiresAt != null &&
                  listingExpiresAt!.difference(DateTime.now()) <= const Duration(days: 7)));

  String get coverImageUrl => images.isNotEmpty
      ? (images..sort((a, b) => a.order.compareTo(b.order))).first.url
      : '';

  factory AgentOwnedListing.fromJson(Map<String, dynamic> json) {
    final masterProperty = json['masterProperty'] as Map<String, dynamic>?;
    final count = json['_count'] as Map<String, dynamic>?;
    return AgentOwnedListing(
      id: json['id'] as String,
      slug: json['slug'] as String,
      title: json['title'] as String,
      listingType: json['listingType'] as String,
      propertyType: json['propertyType'] as String,
      price: (json['price'] as num).toInt(),
      approvalStatus: json['approvalStatus'] as String? ?? 'PENDING',
      source: json['source'] as String? ?? 'AGENT',
      images: (json['images'] as List<dynamic>? ?? [])
          .map((e) => PublicListingImage.fromJson(e as Map<String, dynamic>))
          .toList(),
      city: (masterProperty?['city'] as String?) ?? '',
      locality: masterProperty?['locality'] as String?,
      unlockCount: (count?['unlocks'] as num?)?.toInt() ?? 0,
      listingPlan: json['listingPlan'] as String? ?? 'BASIC',
      isDelisted: json['isDelisted'] as bool? ?? false,
      listingExpiresAt: json['listingExpiresAt'] != null
          ? DateTime.parse(json['listingExpiresAt'] as String).toLocal()
          : null,
      raw: json,
    );
  }
}
