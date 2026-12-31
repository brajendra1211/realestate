import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/network/api_client.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/utils/property_type_options.dart';
import '../../core/utils/amount_words.dart';
import '../../core/utils/location_helper.dart';
import '../../core/utils/validators.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/form_error_banner.dart';
import '../../core/utils/property_type_spec.dart';
import '../../core/widgets/form_section.dart';
import '../../core/widgets/type_specific_fields.dart';
import '../../services/agent_listings_service.dart';
import '../../services/agent_work_service.dart';
import '../../services/owner_service.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/widgets/property_type_field.dart';
import '../../core/widgets/nearby_places_card.dart';
import '../../core/widgets/photo_tag_tile.dart';
import '../../core/widgets/property_address_fields.dart';

/// The property details form. In the Sell / Rent Out flow the PARTNER fills it in at the property
/// ([asAgent]); the old owner flow still opens it for the owner. At least one photo is required.
/// With [saved] it opens filled in, to change it; with [listingId] too, it changes that listing of the partner.
class OwnerDetailsScreen extends StatefulWidget {
  const OwnerDetailsScreen({super.key, required this.token, this.requestId, this.purpose = 'RENT', this.asAgent = false, this.initialType, this.owner = const {}, this.saved, this.listingId});
  final String? initialType;

  /// What the owner typed on Sell / Rent Out: bhk, area (sq ft), land ("2 Bigha"), price, locality.
  final Map<String, String> owner;

  /// The details saved before, as this form sent them.
  final Map<String, dynamic>? saved;
  final String? listingId;
  final String token;
  final String? requestId;
  final String purpose;
  final bool asAgent;

  @override
  State<OwnerDetailsScreen> createState() => _OwnerDetailsScreenState();
}

class _OwnerDetailsScreenState extends State<OwnerDetailsScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _title = TextEditingController(text: widget.saved?['title'] as String?);
  late final _desc = TextEditingController(text: widget.saved?['description'] as String?);
  late final _address = PropertyAddress(locality: widget.owner['locality'] ?? '', city: widget.owner['city'] ?? '', saved: widget.saved?['exactAddress'] as String? ?? '');
  String _pin = '';
  final _rent = TextEditingController();
  final _token = TextEditingController();
  final Map<String, String> _photoTags = {};

  late final OwnerService _service = OwnerService(ApiClient.instance.dio);
  late final AgentWorkService _agentService = AgentWorkService(ApiClient.instance.dio);
  late final AgentListingsService _listings = AgentListingsService(ApiClient.instance.dio);
  bool get _sell => widget.purpose == 'SELL';
  bool get _editsListing => widget.listingId != null;
  late String _type = [widget.saved?['propertyType'], widget.initialType, 'APARTMENT'].firstWhere((x) => kPropertyTypeOptions.any((t) => t.$2 == x)) as String;
  // Only the fields the chosen property type needs (bedrooms for a flat, sharing for a PG, dimensions for a plot, ...).
  final TypeFieldsValues _typeValues = TypeFieldsValues();
  final List<String> _photos = [];
  double? _lat;
  double? _lng;
  bool _locating = false;
  bool _uploading = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _typeValues.setType(_type);
    if (widget.saved case final saved?) {
      _fillSaved(saved);
    } else {
      _fillFromOwner();
    }
    // A saved property keeps its place: the partner may be anywhere while changing it.
    if (_lat == null && !_editsListing) _askLocation();
  }

  void _fillSaved(Map<String, dynamic> saved) {
    _typeValues.fill(saved);
    _rent.text = '${saved['price'] ?? ''}';
    _syncToken();
    _lat = (saved['latitude'] as num?)?.toDouble();
    _lng = (saved['longitude'] as num?)?.toDouble();
    _photos.addAll([for (final url in (saved['images'] as List?) ?? const []) '$url']);
    final tags = saved['imageTags'];
    if (tags is Map) tags.forEach((url, tag) => _photoTags['$url'] = '$tag');
  }

  void _fillFromOwner() {
    final o = widget.owner;
    _rent.text = o['price'] ?? '';
    _syncToken();
    _typeValues.set('bedrooms', o['bhk'] ?? '');
    _typeValues.set('areaSqft', o['area'] ?? '');
    if (_type == 'BUSINESS_SETUP') _typeValues.set('td_businessType', o['society'] ?? '');
    final land = o['land'] ?? '';
    _typeValues.set('td_landBigha', RegExp(r'([\d.]+)\s*Bigha').firstMatch(land)?.group(1) ?? '');
    _typeValues.set('td_landAcre', RegExp(r'([\d.]+)\s*Acre').firstMatch(land)?.group(1) ?? '');
  }

  @override
  void dispose() {
    for (final c in [_title, _desc, _rent, _token]) {
      c.dispose();
    }
    _address.dispose();
    super.dispose();
  }

  Future<void> _askLocation({bool openSettings = false}) async {
    setState(() { _locating = true; });
    final pos = openSettings ? await getCurrentLocationOrSettings() : await getCurrentLocation();
    if (!mounted) return;
    setState(() {
      _locating = false;
      if (pos != null) {
        _lat = pos.latitude;
        _lng = pos.longitude;
      }
    });
  }

  Future<void> _addPhotos() async {
    final picked = await ImagePicker().pickMultiImage(imageQuality: 80);
    if (picked.isEmpty) return;
    setState(() {
      _uploading = true;
      _error = null;
    });
    try {
      for (final f in picked) {
        if (_photos.length >= 12) break;
        _photos.add(_editsListing ? await _listings.uploadImage(f.path) : await _service.uploadPhoto(widget.token, f.path));
      }
    } catch (e) {
      _error = ownerErrorMessage(e);
    } finally {
      if (mounted) setState(() { _uploading = false; });
    }
  }

  /// The token is fixed: ₹50,000 for a sale; 10% of the monthly rent for a rental, but at most ₹50,000 (a rent above ₹5,00,000).
  void _syncToken() {
    if (_sell) {
      _token.text = '50000';
      return;
    }
    final price = _int(_rent) ?? 0;
    _token.text = price > 0 ? (price / 10).round().clamp(1, 50000).toString() : '';
  }

  /// On the partner's own listing the deposit is theirs to type, among the property's fields.
  bool get _ownDeposit => widget.saved?['selfListed'] == true;
  bool get _showToken => !_ownDeposit && _typeValues.spec.fields.contains('securityDeposit');

  int? _int(TextEditingController c) => int.tryParse(c.text.trim().replaceAll(',', ''));
  String? _txt(String s) => s.trim().isEmpty ? null : s.trim();

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_photos.isEmpty && !_ownDeposit) {
      setState(() { _error = 'Please add at least one photo of the property.'; });
      return;
    }
    // The phone's own position is the better map point: this form is filled in at the property. A saved one gives way
    // to a location chosen now.
    final chosen = _address.point?.split(',').map(double.parse).toList();
    final useChosen = chosen != null && (_lat == null || widget.saved != null);
    if (_showToken) _typeValues.set('securityDeposit', _token.text.trim().replaceAll(',', ''));
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final payload = <String, dynamic>{
        'title': _title.text.trim(),
        'description': _desc.text.trim(),
        'propertyType': _type,
        ..._typeValues.toPayload(),
        'price': _int(_rent) ?? 0,
        'locality': _txt(_address.locality),
        'exactAddress': _address.full,
        'latitude': useChosen ? chosen[0] : _lat,
        'longitude': useChosen ? chosen[1] : _lng,
        // This form has no box for these two: they stay as they were.
        'videoUrl': widget.saved?['videoUrl'],
        'amenities': widget.saved?['amenities'],
        'images': _photos,
        'imageTags': propertyTypeHasBhk(_typeValues.type) ? _photoTags : <String, String>{},
      };
      if (_editsListing) {
        await _listings.updateListing(widget.listingId!, payload);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Changes saved.')));
          Navigator.of(context).pop(true);
        }
        return;
      }
      if (widget.asAgent) {
        await _agentService.submitRequestDetails(widget.requestId!, payload);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Details saved. Now verify with the owner\'s OTP.')));
          context.pop();
        }
        return;
      }
      await _service.submitDetails(widget.token, payload);
      if (mounted) context.go(RoutePaths.ownerStatus);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ownerErrorMessage(e);
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: Text(widget.saved != null ? 'Edit property details' : widget.asAgent ? 'Add property details' : 'Property details')),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              if (_error != null) ...[FormErrorBanner(message: _error!), const SizedBox(height: AppSpacing.md)],
              if (!_editsListing) ...[_locationCard(), const SizedBox(height: AppSpacing.md)],
              FormSection(
                title: 'About the property',
                children: [
                  if (!_editsListing)
                    PropertyTypeField(
                      value: _type,
                      onChanged: (v) => setState(() {
                        _type = v;
                        _typeValues.setType(v);
                      }),
                    ),
                  TextFormField(
                    controller: _title,
                    decoration: const InputDecoration(labelText: 'Title', hintText: 'e.g. 2 BHK in Sector 62'),
                    validator: (v) => Validators.required(v, label: 'Title'),
                  ),
                  // A warehouse asks for its total land area right under the title.
                  if (_type == 'WAREHOUSE') TypeSpecificFields(values: _typeValues, onlyFields: const {}, onlyExtras: const {'landAreaSqft'}),
                  TypeSpecificFields(values: _typeValues, price: _rent, listingType: _sell ? 'SALE' : 'RENT', hiddenFields: {if (!_ownDeposit) 'securityDeposit'}, hiddenExtras: {if (_pin.isNotEmpty) 'pinCode', if (_type == 'WAREHOUSE') 'landAreaSqft'}),
                  TextFormField(
                    controller: _desc,
                    maxLines: 4,
                    decoration: const InputDecoration(labelText: 'Description'),
                    validator: (v) => Validators.required(v, label: 'Description'),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              FormSection(
                title: _sell ? 'Price' : 'Rent',
                children: [
                  TextFormField(
                    controller: _rent,
                    onChanged: (_) => setState(_syncToken),
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                    decoration: InputDecoration(
                      labelText: _sell ? 'Expected price (₹)' : 'Monthly rent (₹)',
                      helperText: (_int(_rent) ?? 0) > 0 ? '${amountInWords(_int(_rent)!)}${_sell ? '' : ' per month'}' : null,
                      helperMaxLines: 2,
                    ),
                    validator: (v) => (_int(_rent) ?? 0) > 0 ? null : (_sell ? 'Enter the price' : 'Enter the monthly rent'),
                  ),
                  if (_showToken)
                    TextFormField(
                      controller: _token,
                      readOnly: true,
                      decoration: InputDecoration(
                        labelText: 'Token amount (₹)',
                        helperText: (_int(_token) ?? 0) > 0 ? '${amountInWords(_int(_token)!)} · ${_sell ? 'fixed for a sale' : '10% of the monthly rent, at most ₹50,000'}' : (_sell ? 'Fixed ₹50,000 for a sale' : '10% of the monthly rent (at most ₹50,000) is filled in'),
                        helperMaxLines: 2,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              FormSection(
                title: 'Location',
                subtitle: 'The full address is only shown to the partner who verifies the property.',
                children: [
                  if (_editsListing)
                    TextFormField(
                      controller: _address.typed,
                      minLines: 2,
                      maxLines: 4,
                      decoration: const InputDecoration(labelText: 'Full address'),
                      validator: (t) => Validators.required(t, label: 'Full address'),
                    )
                  else
                    PropertyAddressFields(
                      value: _address,
                      near: widget.owner['city'] ?? '',
                      onPlace: (place) {
                        _typeValues.set('td_pinCode', place.pincode);
                        setState(() { _pin = place.pincode; });
                      },
                    ),
                  if (widget.asAgent && _lat != null && _lng != null) NearbyPlacesCard(latitude: _lat!, longitude: _lng!),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              FormSection(
                title: 'Photos',
                subtitle: 'Clear photos of every room. Under each photo, choose which room it is.',
                children: [
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: [
                      for (final url in _photos)
                        PhotoTagTile(
                          key: ValueKey(url),
                          image: NetworkImage(url.startsWith('http') ? url : '${ApiClient.baseUrl}$url'),
                          askRoom: propertyTypeHasBhk(_typeValues.type),
                          tag: _photoTags[url],
                          onTag: (t) => setState(() => _photoTags[url] = t),
                          onRemove: () => setState(() {
                            _photos.remove(url);
                            _photoTags.remove(url);
                          }),
                        ),
                    ],
                  ),
                  AppButton(
                    label: _photos.isEmpty ? 'Add photos' : 'Add more photos',
                    icon: Icons.add_a_photo_outlined,
                    variant: AppButtonVariant.secondary,
                    loading: _uploading,
                    onPressed: _uploading ? null : _addPhotos,
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
              AppButton(label: _editsListing ? 'Save changes' : widget.asAgent ? 'Save details' : 'Submit for verification', icon: Icons.send_outlined, loading: _busy, expand: true, onPressed: _busy ? null : _submit),
              const SizedBox(height: AppSpacing.lg),
            ],
          ),
        ),
      ),
    );
  }

  Widget _locationCard() {
    final ok = _lat != null && _lng != null;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: ok ? AppColors.success.withValues(alpha: 0.08) : AppColors.warning.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: ok ? AppColors.success.withValues(alpha: 0.3) : AppColors.warning.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(ok ? Icons.location_on : Icons.location_off_outlined, color: ok ? AppColors.success : AppColors.warning),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              _locating
                  ? 'Getting your location…'
                  : ok
                      ? 'Location captured at the property.'
                      : 'Location is OFF. Turn it on and stand at the property for the best partner match. You can also continue: we will find the spot from your address.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
          if (!ok && !_locating) TextButton(onPressed: () => _askLocation(openSettings: true), child: const Text('Turn on')),
        ],
      ),
    );
  }
}
