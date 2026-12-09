import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../models/agent_owned_listing.dart';
import '../../../services/agent_booking_service.dart';
import '../../../services/agent_listings_service.dart';

/// Property bookings: send a buyer the booking link / QR (token money) and see the booking history.
class AgentBookingsScreen extends StatefulWidget {
  const AgentBookingsScreen({super.key});

  @override
  State<AgentBookingsScreen> createState() => _AgentBookingsScreenState();
}

class _AgentBookingsScreenState extends State<AgentBookingsScreen> {
  late final AgentBookingService _service = AgentBookingService(ApiClient.instance.dio);
  late final AgentListingsService _listingsService = AgentListingsService(ApiClient.instance.dio);
  List<AgentBooking>? _history;
  List<AgentOwnedListing> _listings = [];
  String? _listingId;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  bool _busy = false;
  String? _error;
  BookingLink? _link;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final h = await _service.history();
      final l = await _listingsService.getListings();
      if (!mounted) return;
      setState(() {
        _history = h;
        _listings = l.where((x) => !x.isDelisted && x.approvalStatus == 'APPROVED').toList();
        _listingId ??= _listings.isEmpty ? null : _listings.first.id;
      });
    } catch (_) {
      if (mounted) setState(() { _history ??= []; });
    }
  }

  Future<void> _send() async {
    if (_listingId == null) return;
    setState(() {
      _busy = true;
      _error = null;
      _link = null;
    });
    try {
      final link = await _service.create(listingId: _listingId!, buyerName: _name.text.trim(), buyerPhone: _phone.text.trim());
      if (!mounted) return;
      setState(() { _link = link; });
      _load();
    } catch (e) {
      if (mounted) setState(() { _error = e.toString().replaceFirst('Exception: ', ''); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  BadgeKind _kind(String s) => switch (s) {
        'PAID' => BadgeKind.success,
        'PENDING' => BadgeKind.warning,
        _ => BadgeKind.danger,
      };

  Future<void> _open(Uri uri) async {
    if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not open it on this phone.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const BackAppBar(title: Text('Bookings')),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text('Book a property for a buyer', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Text('The buyer pays token money (₹50,000 for a sale, 10% of the rent for a rental, at most ₹50,000). The property is then tagged Booked and you are notified.', style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: AppSpacing.md),
          if (_listings.isEmpty)
            const Text('You have no approved listings to book yet.')
          else ...[
            DropdownButtonFormField<String>(
              initialValue: _listingId,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Property'),
              items: [for (final l in _listings) DropdownMenuItem(value: l.id, child: Text(l.title, overflow: TextOverflow.ellipsis))],
              onChanged: (v) => setState(() { _listingId = v; }),
            ),
            const SizedBox(height: AppSpacing.sm),
            TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Buyer name')),
            const SizedBox(height: AppSpacing.sm),
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
              decoration: const InputDecoration(labelText: 'Buyer mobile', prefixText: '+91 '),
            ),
            if (_error != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(_error!, style: const TextStyle(color: AppColors.error)),
            ],
            const SizedBox(height: AppSpacing.md),
            AppButton(label: 'Send booking link', expand: true, loading: _busy, onPressed: _busy ? null : _send),
          ],
          if (_link != null) ...[
            const SizedBox(height: AppSpacing.md),
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(color: AppColors.success.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(AppRadius.md)),
              child: Column(
                children: [
                  Text('Booking link ready: ₹${_link!.amount}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(_link!.whatsappSent ? 'Sent to the buyer on WhatsApp.' : 'Share the link or let the buyer scan this QR.'),
                  if (_link!.qr != null) ...[
                    const SizedBox(height: AppSpacing.sm),
                    Container(
                      color: Colors.white,
                      padding: const EdgeInsets.all(8),
                      child: Image.memory(base64Decode(_link!.qr!.split(',').last), width: 180, height: 180),
                    ),
                  ],
                  SelectableText(_link!.url),
                  TextButton(
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: _link!.url));
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
                    },
                    child: const Text('Copy link'),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          Text('Booking history', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: AppSpacing.sm),
          if (_history == null)
            const Center(child: CircularProgressIndicator())
          else if (_history!.isEmpty)
            const Text('No bookings yet.')
          else
            for (final b in _history!)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(b.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleSmall)),
                          StatusBadge(label: b.status, kind: _kind(b.status)),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text('₹${b.amount}${b.when != null ? ' · ${b.when!.toLocal().toString().substring(0, 16)}' : ''}', style: Theme.of(context).textTheme.bodySmall),
                      const Divider(height: AppSpacing.lg),
                      Text('Buyer', style: Theme.of(context).textTheme.labelLarge),
                      Text('${b.buyerName} · ${b.buyerPhone}'),
                      if ((b.buyerCity ?? '').isNotEmpty) Text('City: ${b.buyerCity}'),
                      if ((b.buyerEmail ?? '').isNotEmpty) Text(b.buyerEmail!),
                      if ((b.visitPreference ?? '').isNotEmpty) Text('Can visit: ${b.visitPreference}', style: const TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: AppSpacing.sm),
                      Text('Property', style: Theme.of(context).textTheme.labelLarge),
                      Text(b.propertyAddress.isEmpty ? '—' : b.propertyAddress),
                      const SizedBox(height: AppSpacing.sm),
                      Wrap(
                        spacing: AppSpacing.sm,
                        children: [
                          OutlinedButton.icon(
                            onPressed: () => _open(Uri.parse('tel:${b.buyerPhone}')),
                            icon: const Icon(Icons.call_outlined, size: 18),
                            label: const Text('Call buyer'),
                          ),
                          if (b.propertyMapUrl != null)
                            OutlinedButton.icon(
                              onPressed: () => _open(Uri.parse(b.propertyMapUrl!)),
                              icon: const Icon(Icons.place_outlined, size: 18),
                              label: const Text('Property location'),
                            ),
                          if (b.buyerMapUrl != null)
                            OutlinedButton.icon(
                              onPressed: () => _open(Uri.parse(b.buyerMapUrl!)),
                              icon: const Icon(Icons.person_outline, size: 18),
                              label: const Text('Buyer location'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
