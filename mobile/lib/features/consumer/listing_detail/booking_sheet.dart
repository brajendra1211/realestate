import 'package:flutter/material.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/payments/razorpay_checkout.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/input_formats.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../models/listing_detail.dart';
import '../../../services/public_listings_service.dart';
import 'booked_celebration.dart';

/// Opens the in-app booking sheet. Returns true when the booking was paid.
Future<bool?> showBookingSheet(BuildContext context, {required PublicListingsService service, required ListingDetail listing}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _BookingSheet(service: service, listing: listing),
  );
}

class _BookingSheet extends StatefulWidget {
  const _BookingSheet({required this.service, required this.listing});
  final PublicListingsService service;
  final ListingDetail listing;

  @override
  State<_BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends State<_BookingSheet> {
  final _altPhone = TextEditingController();
  final _email = TextEditingController();
  SelfBooking? _booking;
  bool _busy = false;
  bool _paid = false;
  String? _error;

  @override
  void dispose() {
    _altPhone.dispose();
    _email.dispose();
    super.dispose();
  }

  String _message(Object e) {
    if (e is ApiException) return e.code.contains(' ') ? e.code : errorMessageFor(e);
    if (e is String) return e;
    return 'Something went wrong. Please try again.';
  }

  Future<void> _pay() async {
    // Checked before paying: afterwards a wrong entry would just be lost.
    final alt = _altPhone.text.trim();
    final email = _email.text.trim();
    final bad = (alt.isEmpty ? null : Validators.mobile10(alt)) ??
        (email.isNotEmpty && !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email) ? 'Enter a valid email address.' : null);
    if (bad != null) {
      setState(() { _error = bad; });
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      // The booking is made once; if the buyer closes the payment and tries again, the same one is reused.
      final booking = _booking ??= await widget.service.bookListing(widget.listing.id);
      final order = await widget.service.bookingOrder(booking.token);
      final paid = await openRazorpayCheckout(
        keyId: order.keyId,
        orderId: order.orderId,
        amountPaise: order.amountPaise,
        description: 'Booking: ${widget.listing.title}',
      );
      if (paid == null) {
        if (mounted) setState(() => _busy = false);
        return;
      }
      await widget.service.verifyBooking(booking.token, orderId: paid.orderId, paymentId: paid.paymentId, signature: paid.signature);
      // What the buyer told us is a nice-to-have: a failure here must not undo a paid booking.
      try {
        await widget.service.saveBookingDetails(booking.token, altPhone: alt, email: email);
      } catch (_) {}
      if (mounted) setState(() { _paid = true; _busy = false; });
    } catch (e) {
      if (mounted) setState(() { _busy = false; _error = _message(e); });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    final listing = widget.listing;
    return Padding(
      padding: EdgeInsets.fromLTRB(AppSpacing.md, 0, AppSpacing.md, AppSpacing.md + bottom),
      child: SingleChildScrollView(child: _paid ? _success(context) : _form(context, listing)),
    );
  }

  Widget _form(BuildContext context, ListingDetail listing) {
    final isRent = listing.listingType == 'RENT';
    final amount = isRent ? (listing.price * 10 / 100).round().clamp(1, 50000) : 50000;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Book this property', style: AppTextStyles.h3),
        const SizedBox(height: 4),
        Text(listing.title, maxLines: 2, overflow: TextOverflow.ellipsis),
        const SizedBox(height: AppSpacing.md),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(color: AppColors.primary.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(12)),
          child: Text(
            isRent ? 'Booking amount (10% of the rent, at most ₹50,000): ${Formatters.price(amount)}' : 'Booking amount: ₹50,000',
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text('Once paid, this property is booked for you and closed for other buyers.', style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: AppSpacing.md),
        Text('Tell the partner about you (optional)', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _altPhone, keyboardType: TextInputType.phone, inputFormatters: phoneFormatters, decoration: const InputDecoration(labelText: 'Alternate mobile number')),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
        if (_error != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Text(_error!, style: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w600)),
        ],
        const SizedBox(height: AppSpacing.md),
        AppButton(label: _busy ? 'Please wait…' : 'Pay ${Formatters.price(amount)} & book', expand: true, onPressed: _busy ? null : _pay),
      ],
    );
  }

  Widget _success(BuildContext context) {
    return BookedCelebration(title: widget.listing.title, onDone: () => Navigator.of(context).pop(true));
  }
}
