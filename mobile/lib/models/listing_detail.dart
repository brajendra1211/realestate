import 'public_listing.dart';

class NearbyPlace {
  const NearbyPlace({required this.category, required this.name, required this.distanceKm, required this.emoji});
  final String category;
  final String name;
  final double distanceKm;
  final String emoji;
}

/// A partner shown under an unlocked property: the one who listed it, or one attached after accepting a buzzer. Only the
/// property's first partner has a [phone]; the others are shown by name and code.
class ListingPartner {
  const ListingPartner({required this.name, this.code, this.shopName, this.phone, required this.attached});
  final String name;
  final String? code;
  final String? shopName;
  final String? phone;
  final bool attached;
}

/// Where this person's own buzzer stands (buyer after unlocking, or the owner of the listing).
class BuzzState {
  const BuzzState({required this.ringing, required this.stage, required this.rebuzzInSeconds, required this.acceptedBy, this.note});
  final bool ringing;
  final String stage;
  final int rebuzzInSeconds;
  final List<String> acceptedBy;
  /// Shown instead of the usual line (the buzzer waits for the morning).
  final String? note;

  factory BuzzState.fromJson(Map<String, dynamic> j) => BuzzState(
        ringing: j['ringing'] as bool? ?? false,
        stage: j['stage'] as String? ?? '',
        rebuzzInSeconds: (j['rebuzzInSeconds'] as num?)?.toInt() ?? 0,
        acceptedBy: (j['acceptedBy'] as List<dynamic>? ?? []).map((e) => e.toString()).toList(),
        note: j['note'] as String?,
      );
}

/// The buyer's one partner, shown on every property in place of the Buzzer button. [name] is null while the
/// buyer's buzzer on [waitingFor] is still looking for a partner.
class YourPartner {
  const YourPartner({this.name, this.code, this.phone, required this.waitingFor});
  final String? name;
  final String? code;
  final String? phone;
  final String waitingFor;
}

class SpecRow {
  const SpecRow({required this.label, required this.value, this.section = 'Property details'});
  final String label;
  final String value;

  /// Heading this row stands under. The server sends the rows already in order.
  final String section;
}

/// The teaser/unlock-gated shape returned by `GET /api/listings/{slug}`.
/// [unlocked] flips to true once the logged-in buyer has paid to unlock
/// this listing (`POST /api/listings/{slug}/unlock`) — the post-unlock
/// fields (exactAddress/agent*/shop*) are only present then.
class ListingDetail {
  const ListingDetail({
    required this.id,
    required this.slug,
    required this.title,
    required this.description,
    required this.listingType,
    required this.propertyType,
    this.bedrooms,
    this.bathrooms,
    this.areaSqft,
    this.specs = const [],
    this.nearby = const [],
    this.partners = const [],
    this.buzz,
    this.canBuzz = false,
    this.yourPartner,
    this.changingPartner = false,
    required this.price,
    this.amenities,
    this.videoUrl,
    required this.images,
    required this.city,
    this.locality,
    required this.unlocked,
    this.detailsLocked = false,
    this.isBooked = false,
    this.propertyCode,
    this.unlockFee = 9,
    this.exactAddress,
    this.latitude,
    this.longitude,
    this.agentCode,
    this.agentName,
    this.agentPhone,
    this.shopName,
    this.shopLatitude,
    this.shopLongitude,
  });

  final String id;
  final String slug;
  final String title;
  final String description;
  final String listingType;
  final String propertyType;
  final int? bedrooms;
  final int? bathrooms;
  final int? areaSqft;

  /// Labelled details for this property type, ready to show (a plot's dimensions, a PG's sharing and meals, ...).
  final List<SpecRow> specs;

  /// Mall, school, college, hospital, metro, ... found automatically from map data.
  final List<NearbyPlace> nearby;

  /// After unlocking: the listing partner plus partners attached to this property, the buzzer state and whether the
  /// signed-in person (buyer / owner) can press the Buzzer button.
  final List<ListingPartner> partners;
  final BuzzState? buzz;
  final bool canBuzz;
  final YourPartner? yourPartner;

  /// The buyer left their partner and has not rung for a new one yet.
  final bool changingPartner;
  final int price;
  final String? amenities;
  final String? videoUrl;
  final List<PublicListingImage> images;
  final String city;
  final String? locality;
  final bool unlocked;

  /// True until the visitor signs in (name + number + OTP): the server then sends only the top card.
  final bool detailsLocked;
  final bool isBooked;
  final String? propertyCode;
  final int unlockFee;
  final String? exactAddress;

  /// The property's pin; only sent once the listing is unlocked.
  final double? latitude;
  final double? longitude;
  final String? agentCode;
  final String? agentName;
  final String? agentPhone;
  final String? shopName;
  final double? shopLatitude;
  final double? shopLongitude;

  List<String> get amenityList => (amenities ?? '')
      .split(',')
      .map((a) => a.trim())
      .where((a) => a.isNotEmpty)
      .toList();

  List<String> get videoUrls {
    if (videoUrl == null || videoUrl!.trim().isEmpty) return [];
    final text = videoUrl!.trim();
    return text
        .split(RegExp(r'[\n,\r\t]+'))
        .map((u) => u.trim())
        .where((u) => u.isNotEmpty && (u.startsWith('http://') || u.startsWith('https://')))
        .toList();
  }

  factory ListingDetail.fromJson(Map<String, dynamic> json) {
    return ListingDetail(
      id: json['id'] as String,
      slug: json['slug'] as String,
      title: json['title'] as String,
      description: json['description'] as String? ?? '',
      listingType: json['listingType'] as String,
      propertyType: json['propertyType'] as String,
      bedrooms: (json['bedrooms'] as num?)?.toInt(),
      bathrooms: (json['bathrooms'] as num?)?.toInt(),
      areaSqft: (json['areaSqft'] as num?)?.toInt(),
      specs: (json['specs'] as List<dynamic>? ?? [])
          .map((e) => SpecRow(
                label: (e as Map)['label'] as String,
                value: e['value'] as String,
                section: e['section'] as String? ?? 'Property details',
              ))
          .toList(),
      nearby: (json['nearby'] as List<dynamic>? ?? [])
          .map((e) => NearbyPlace(
                category: (e as Map)['category'] as String,
                name: e['name'] as String? ?? '',
                distanceKm: (e['distanceKm'] as num).toDouble(),
                emoji: e['emoji'] as String? ?? '📍',
              ))
          .toList(),
      partners: (json['partners'] as List<dynamic>? ?? [])
          .map((e) => ListingPartner(
                name: (e as Map)['name'] as String? ?? '',
                code: e['code'] as String?,
                shopName: e['shopName'] as String?,
                phone: e['phone'] as String?,
                attached: e['role'] == 'ATTACHED',
              ))
          .toList(),
      buzz: json['buzz'] is Map ? BuzzState.fromJson(Map<String, dynamic>.from(json['buzz'] as Map)) : null,
      canBuzz: json['canBuzz'] as bool? ?? false,
      changingPartner: json['changing'] == true,
      yourPartner: switch (json['yourPartner']) {
        final Map y => YourPartner(
            name: y['name'] as String?,
            code: y['code'] as String?,
            phone: y['phone'] as String?,
            waitingFor: y['waitingFor'] as String? ?? '',
          ),
        _ => null,
      },
      price: (json['price'] as num).toInt(),
      amenities: json['amenities'] as String?,
      videoUrl: json['videoUrl'] as String?,
      images: (json['images'] as List<dynamic>? ?? [])
          .map((e) => PublicListingImage.fromJson(e as Map<String, dynamic>))
          .toList(),
      city: json['city'] as String? ?? '',
      locality: json['locality'] as String?,
      unlocked: json['unlocked'] as bool? ?? false,
      detailsLocked: json['detailsLocked'] as bool? ?? false,
      isBooked: json['isBooked'] as bool? ?? false,
      propertyCode: json['masterPropertyId'] as String?,
      unlockFee: (json['unlockFee'] as num?)?.toInt() ?? 9,
      exactAddress: json['exactAddress'] as String?,
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      agentCode: json['agentCode'] as String?,
      agentName: json['agentName'] as String?,
      agentPhone: json['agentPhone'] as String?,
      shopName: json['shopName'] as String?,
      shopLatitude: (json['shopLatitude'] as num?)?.toDouble(),
      shopLongitude: (json['shopLongitude'] as num?)?.toDouble(),
    );
  }
}
