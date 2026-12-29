import 'package:flutter_test/flutter_test.dart';

import 'package:bayaestate_app/models/agent_owned_listing.dart';
import 'package:bayaestate_app/services/self_listing_service.dart';

/// The reason under a status comes from the server, and so does whether money can be taken; an older server sends neither.
void main() {
  Map<String, dynamic> row([Map<String, dynamic> more = const {}]) => {
        'id': 'l1', 'slug': 's', 'title': 'Flat', 'listingType': 'RENT', 'propertyType': 'APARTMENT', 'price': 45000,
        'approvalStatus': 'APPROVED', 'isDelisted': true, ...more,
      };
  const hidden = {'label': 'Hidden', 'tone': 'bad', 'reason': 'Our team has hidden it from buyers. Reason: Wrong price.'};

  test('a listing our team has hidden says why and offers no payment', () {
    final l = AgentOwnedListing.fromJson(row({'statusInfo': hidden, 'due': null}));
    expect(l.status!.label, 'Hidden');
    expect(l.status!.reason, contains('Wrong price'));
    expect(l.needsRenewal, isFalse);
    expect(SelfListing.fromJson(row({'statusInfo': hidden, 'due': null, 'paid': true})).canPay, isFalse);
  });

  test('an ended listing can be renewed', () {
    expect(AgentOwnedListing.fromJson(row({'due': 'RENEWAL'})).needsRenewal, isTrue);
    expect(SelfListing.fromJson(row({'due': 'FIRST', 'paid': false})).canPay, isTrue);
  });

  test('a server that does not send the reason yet still works', () {
    final l = AgentOwnedListing.fromJson(row());
    expect(l.status, isNull);
    expect(l.needsRenewal, isTrue);
    expect(SelfListing.fromJson(row({'paid': false})).canPay, isTrue);
    expect(SelfListing.fromJson(row({'paid': true})).canPay, isFalse);
  });
}
