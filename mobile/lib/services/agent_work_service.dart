import 'package:dio/dio.dart';

import '../core/network/api_exception.dart';
import '../models/listing_status.dart';
import 'owner_service.dart';

/// An owner request offered to this partner by the buzzer (no owner contact yet).
class OwnerBuzz {
  OwnerBuzz(Map<String, dynamic> j)
      : id = j['id'] as String,
        city = j['city'] as String? ?? '',
        locality = j['locality'] as String?,
        plan = j['plan'] as String? ?? 'BASIC',
        purpose = j['purpose'] as String? ?? 'RENT',
        propertyType = j['propertyType'] as String?,
        ask = j['ask'] as String? ?? '',
        agentSplit = (j['agentSplit'] as num?)?.toInt() ?? 0,
        buzzCount = (j['buzzCount'] as num?)?.toInt() ?? 0,
        round = 'o:${j['id']}:${j['searchStartedAt']}',
        distanceKm = (j['distanceKm'] as num?)?.toDouble(),
        mapUrl = j['mapUrl'] as String?,
        fresh = j['fresh'] == true,
        property = j['property'] is Map ? Map<String, dynamic>.from(j['property'] as Map) : null;

  final String id;
  final String city;
  final String? locality;
  final String plan;
  final String purpose;
  final String? propertyType;
  final String ask;
  final int agentSplit;
  final int buzzCount;
  final double? distanceKm;
  final String? mapUrl;
  final Map<String, dynamic>? property;
  /// Buzzed in the last few minutes.
  final bool fresh;

  bool get sell => purpose == 'SELL';
  String get key => 'o:$id:$buzzCount';
  /// Stays the same while the buzzer widens step by step; changes when the search starts again.
  final String round;
}

class BuyerBuzz {
  BuyerBuzz(Map<String, dynamic> j)
      : id = j['id'] as String,
        title = j['title'] as String? ?? '',
        summary = j['summary'] as String? ?? '',
        primary = j['primary'] as bool? ?? false,
        fromOwner = j['requesterRole'] == 'OWNER',
        changing = j['changing'] == true,
        where = j['where'] as String? ?? '',
        kind = j['kind'] as String? ?? '',
        price = (j['price'] as num?)?.toInt(),
        listedByLabel = j['listedByLabel'] as String? ?? '',
        distanceKm = (j['distanceKm'] as num?)?.toDouble(),
        stage = j['stage'] as String? ?? '',
        round = 'b:${j['id']}:${j['cycleStartedAt']}',
        createdAt = DateTime.tryParse(j['createdAt'] as String? ?? ''),
        buzzCount = (j['buzzCount'] as num?)?.toInt() ?? 0,
        fresh = j['fresh'] == true;

  final String id;
  final String title;
  final String summary;
  final bool primary;
  /// True when the owner of the listing is ringing (otherwise a buyer).
  final bool fromOwner;
  /// This buyer had a partner and is looking for another one.
  final bool changing;
  final String where;
  final String kind;
  final int? price;
  final String listedByLabel;
  final double? distanceKm;
  final String stage;
  final int buzzCount;
  final bool fresh;
  final DateTime? createdAt;

  String get key => 'b:$id:$buzzCount';
  /// Stays the same while the buzzer widens step by step; changes when the buyer rings again.
  final String round;
}

/// A customer near this partner asking for one right now ("Find me a channel partner").
class DispatchBuzz {
  DispatchBuzz(Map<String, dynamic> j)
      : id = j['id'] as String,
        summary = j['summary'] as String? ?? '',
        where = j['where'] as String? ?? '',
        budget = j['budget'] as String? ?? '',
        agentSplit = (j['agentSplit'] as num?)?.toInt() ?? 0,
        distanceKm = (j['distanceKm'] as num?)?.toDouble(),
        fresh = j['fresh'] == true;

  final String id;
  final String summary;
  final String where;
  final String budget;
  final int agentSplit;
  final double? distanceKm;
  final bool fresh;

  String get key => 'd:$id';
}

class AcceptedOwnerRequest {
  AcceptedOwnerRequest(Map<String, dynamic> j)
      : id = j['id'] as String,
        status = j['status'] as String,
        ownerName = j['ownerName'] as String? ?? '',
        ownerPhone = j['ownerPhone'] as String? ?? '',
        city = j['city'] as String? ?? '',
        locality = j['locality'] as String?,
        plan = j['plan'] as String? ?? 'BASIC',
        agentSplit = (j['agentSplit'] as num?)?.toInt() ?? 0,
        latitude = (j['latitude'] as num?)?.toDouble(),
        longitude = (j['longitude'] as num?)?.toDouble(),
        listingSlug = j['listingSlug'] as String?,
        listingStatus = ListingStatus.fromJson(j['statusInfo']),
        purpose = j['purpose'] as String? ?? 'RENT',
        propertyType = j['propertyType'] as String?,
        ask = j['ask'] as String? ?? '',
        formToken = j['formToken'] as String? ?? '',
        prefill = {
          for (final (key, value) in [('city', j['city']), ('locality', j['locality']), ('bhk', j['bhk']), ('area', j['areaSqft']), ('land', j['landSize']), ('price', j['expectedPrice']), ('society', j['societyName'])])
            if (value != null) key: '$value',
        },
        details = j['details'] is Map ? Map<String, dynamic>.from(j['details'] as Map) : null;

  final String id;
  final String status;
  final String ownerName;
  final String ownerPhone;
  final String city;
  final String? locality;
  final String plan;
  final int agentSplit;
  final double? latitude;
  final double? longitude;
  final String? listingSlug;

  /// How the listing made from this request is doing now; null before the owner pays.
  final ListingStatus? listingStatus;
  final String purpose;
  final String? propertyType;
  final String ask;
  final String formToken;

  /// What the owner already told us, to start the details form with.
  final Map<String, String> prefill;
  final Map<String, dynamic>? details;

  bool get sell => purpose == 'SELL';
  /// The owner's OTP verified the property (it goes live once the owner pays).
  bool get verified => status == 'AWAITING_PAYMENT' || status == 'SUBMITTED';
  bool get live => status == 'SUBMITTED';
}

/// A buyer of this partner (accepted, or they paid on the partner's QR code): the contact, the property they asked about, and everything else as label / value rows
/// (the server writes the rows, so a new detail shows up without an app update).
class BuyerLead {
  BuyerLead(Map<String, dynamic> j)
      : buyerName = j['buyerName'] as String? ?? 'Buyer',
        buyerPhone = j['buyerPhone'] as String?,
        buyerWhatsapp = j['buyerWhatsapp'] as String? ?? j['buyerPhone'] as String?,
        fromOwner = j['fromOwner'] == true,
        byQr = j['interestId'] == null,
        propertyTitle = j['propertyTitle'] as String? ?? '',
        propertyWhere = j['propertyWhere'] as String? ?? '',
        propertyKind = j['propertyKind'] as String? ?? '',
        propertyPrice = (j['propertyPrice'] as num?)?.toInt(),
        propertyRent = j['propertyRent'] == true,
        propertyPhoto = j['propertyPhoto'] as String?,
        propertySlug = j['propertySlug'] as String?,
        listedByLabel = j['listedByLabel'] as String? ?? '',
        rows = _rows(j['rows']),
        needs = _rows(j['needs']);

  final String buyerName;
  final String? buyerPhone;
  final String? buyerWhatsapp;
  /// True when the owner of the property rang (otherwise a buyer).
  final bool fromOwner;
  /// They paid on this partner's QR code, so there is no property they asked about yet.
  final bool byQr;
  final String propertyTitle;
  final String propertyWhere;
  final String propertyKind;
  final int? propertyPrice;
  final bool propertyRent;
  final String? propertyPhoto;
  /// Null when the property has no page this partner can open.
  final String? propertySlug;
  final String listedByLabel;
  final List<(String, String)> rows;

  /// What the buyer wrote in their own requirement; empty when they never posted one.
  final List<(String, String)> needs;

  static List<(String, String)> _rows(Object? json) => [
        for (final r in (json as List?) ?? const []) ('${(r as List)[0]}', '${r[1]}'),
      ];
}

/// Another partner's property this partner paid to open for a buyer.
class OpenedProperty {
  OpenedProperty(Map<String, dynamic> j)
      : slug = j['slug'] as String,
        title = j['title'] as String? ?? '',
        where = j['where'] as String? ?? '',
        price = (j['price'] as num).toInt(),
        propertyCode = j['propertyCode'] as String?,
        rent = j['rent'] == true;
  final String slug;
  final String title;
  final String where;
  final int price;
  final String? propertyCode;
  final bool rent;
}

class BuyerLeadsData {
  BuyerLeadsData({required this.shopLink, required this.waiting, required this.accepted, this.opened = const [], this.openFee = 1});
  final String? shopLink;
  final List<BuyerBuzz> waiting;
  final List<BuyerLead> accepted;
  final List<OpenedProperty> opened;

  /// What opening one property of another partner costs, in rupees.
  final int openFee;
}

class Brochure {
  Brochure(Map<String, dynamic> j)
      : id = j['id'] as String,
        title = j['title'] as String? ?? '',
        url = j['url'] as String? ?? '',
        createdAt = j['createdAt'] as String? ?? '';
  final String id;
  final String title;
  final String url;
  final String createdAt;
}

class BrochuresData {
  BrochuresData({required this.credits, required this.packPrice, required this.packCredits, required this.brochures});
  final int credits;
  final int packPrice;
  final int packCredits;
  final List<Brochure> brochures;
}

class PaymentOrder {
  const PaymentOrder({required this.orderId, required this.amountPaise, required this.keyId});
  final String orderId;
  final int amountPaise;
  final String keyId;
}

/// REST client for the partner's daily work: buzzer, owner requests (verify with OTP),
/// buyer leads, brochures and plan payments. Server messages are readable.
class AgentWorkService {
  AgentWorkService(this._dio);
  final Dio _dio;

  Future<T> _call<T>(Future<T> Function() fn) async {
    try {
      return await fn();
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    }
  }

  /// Buzzer poll: owner requests and buyers waiting for a partner.
  Future<({List<OwnerBuzz> owners, List<BuyerBuzz> buyers, List<DispatchBuzz> dispatches, int missed})> poll() => _call(() async {
        final res = await _dio.get('/api/agent/listing-requests');
        final d = res.data as Map;
        return (
          owners: ((d['pending'] as List?) ?? []).map((e) => OwnerBuzz(Map<String, dynamic>.from(e as Map))).toList(),
          buyers: ((d['interests'] as List?) ?? []).map((e) => BuyerBuzz(Map<String, dynamic>.from(e as Map))).toList(),
          dispatches: ((d['dispatches'] as List?) ?? []).map((e) => DispatchBuzz(Map<String, dynamic>.from(e as Map))).toList(),
          missed: ((d['missed'] as Map?)?['count'] as num?)?.toInt() ?? 0,
        );
      });

  Future<void> acceptOwner(String id) => _call(() => _dio.post('/api/agent/listing-requests/accept', data: {'id': id}));
  Future<void> acceptBuyer(String id) => _call(() => _dio.post('/api/agent/buyer-interests/accept', data: {'id': id}));

  /// Accepts a nearby customer and returns their name and number.
  Future<({String name, String? phone})> acceptDispatch(String id) => _call(() async {
        final res = await _dio.post('/api/dispatch/$id/accept');
        final buyer = (res.data as Map)['buyer'] as Map?;
        return (name: buyer?['name'] as String? ?? 'Customer', phone: buyer?['phone'] as String?);
      });

  Future<List<AcceptedOwnerRequest>> ownerRequests() => _call(() async {
        final res = await _dio.get('/api/agent/owner-requests');
        return ((res.data as Map)['requests'] as List)
            .map((e) => AcceptedOwnerRequest(Map<String, dynamic>.from(e as Map)))
            .toList();
      });

  /// The partner at the property fills in everything for the owner.
  Future<void> submitRequestDetails(String id, Map<String, dynamic> form) =>
      _call(() => _dio.post('/api/agent/owner-requests/details', data: {'id': id, 'form': form}));

  Future<void> sendVerifyOtp(String id) => _call(() => _dio.post('/api/agent/owner-requests/otp', data: {'id': id}));
  Future<void> verifyOwner(String id, String code) =>
      _call(() => _dio.post('/api/agent/owner-requests/verify', data: {'id': id, 'code': code}));

  Future<BuyerLeadsData> buyerLeads() => _call(() async {
        final res = await _dio.get('/api/agent/buyer-leads');
        final d = res.data as Map;
        return BuyerLeadsData(
          shopLink: d['shopLink'] as String?,
          waiting: ((d['waiting'] as List?) ?? []).map((e) => BuyerBuzz(Map<String, dynamic>.from(e as Map))).toList(),
          accepted: ((d['accepted'] as List?) ?? []).map((e) => BuyerLead(Map<String, dynamic>.from(e as Map))).toList(),
          opened: ((d['opened'] as List?) ?? []).map((e) => OpenedProperty(Map<String, dynamic>.from(e as Map))).toList(),
          openFee: (d['openFee'] as num?)?.toInt() ?? 1,
        );
      });

  Future<BrochuresData> brochures() => _call(() async {
        final res = await _dio.get('/api/agent/brochures');
        final d = res.data as Map;
        return BrochuresData(
          credits: (d['credits'] as num).toInt(),
          packPrice: (d['packPrice'] as num).toInt(),
          packCredits: (d['packCredits'] as num).toInt(),
          brochures: ((d['brochures'] as List?) ?? []).map((e) => Brochure(Map<String, dynamic>.from(e as Map))).toList(),
        );
      });

  Future<Brochure> createBrochure(String property) => _call(() async {
        final res = await _dio.post('/api/agent/brochures', data: {'property': property});
        return Brochure({...Map<String, dynamic>.from(res.data as Map), 'createdAt': ''});
      });

  Future<PaymentOrder> brochureRechargeOrder() => _call(() async {
        final res = await _dio.post('/api/agent/brochures/recharge');
        return _order(res.data as Map);
      });

  Future<void> brochureRechargeVerify(String orderId, String paymentId, String signature) => _call(() => _dio.post(
        '/api/agent/brochures/recharge-verify',
        data: {'orderId': orderId, 'paymentId': paymentId, 'signature': signature},
      ));

  Future<PaymentOrder> planOrder(String planId, {required bool upgrade}) => _call(() async {
        final res = await _dio.post('/api/agent/subscription/order', data: {'planId': planId, 'mode': upgrade ? 'upgrade' : 'register'});
        return _order(res.data as Map);
      });

  Future<void> planVerify(String planId, {required bool upgrade, required String orderId, required String paymentId, required String signature}) =>
      _call(() => _dio.post('/api/agent/subscription/verify', data: {
            'planId': planId,
            'mode': upgrade ? 'upgrade' : 'register',
            'orderId': orderId,
            'paymentId': paymentId,
            'signature': signature,
          }));

  PaymentOrder _order(Map d) {
    final o = d['order'] as Map;
    return PaymentOrder(orderId: o['id'] as String, amountPaise: (o['amount'] as num).toInt(), keyId: d['keyId'] as String);
  }
}

String workError(Object e) => ownerErrorMessage(e);
