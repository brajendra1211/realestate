import 'dart:io';

import 'package:flutter/material.dart';
import '../../../core/widgets/with_amount_words.dart';
import '../../../core/utils/property_type_spec.dart';
import '../../../core/widgets/type_specific_fields.dart';
import '../../../core/widgets/property_type_field.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/form_error_banner.dart';
import '../../../core/utils/property_type_options.dart';
import '../../../core/widgets/form_section.dart';
import '../../../core/widgets/location_picker_field.dart';
import '../../../models/agent_profile.dart';
import '../../../models/geo_option.dart';
import '../../../services/self_listing_service.dart';
import '../../../services/agent_listings_service.dart';
import '../../../services/agent_service.dart';
import '../../../services/geo_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/nearby_places_card.dart';
import '../../../core/widgets/photo_tag_tile.dart';

class AgentListingFormScreen extends StatefulWidget {
  const AgentListingFormScreen({super.key, this.selfPlans});

  /// Set for a "Self Property Sell & Rent Out" listing: the plan to pay is picked here, and the screen pops with the
  /// new listing's id so the caller can take the payment.
  final List<SelfListingPlan>? selfPlans;

  @override
  State<AgentListingFormScreen> createState() => _AgentListingFormScreenState();
}

class _AgentListingFormScreenState extends State<AgentListingFormScreen> {
  late final AgentService _agentService;
  late final AgentListingsService _listingsService;
  late final GeoService _geoService;
  late Future<AgentProfile> _profileFuture;

  final _addressFormKey = GlobalKey<FormState>();
  final _detailsFormKey = GlobalKey<FormState>();

  GeoOption? _selectedCity;
  GeoOption? _selectedLocality;
  final _addressController = TextEditingController();

  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  // Only the fields the chosen property type needs (bedrooms for a flat, sharing for a PG, dimensions for a plot, ...).
  final TypeFieldsValues _typeValues = TypeFieldsValues();
  final _priceController = TextEditingController();
  final Map<String, String> _photoTags = {}; // by picked file path
  final List<TextEditingController> _videoControllers = [TextEditingController()];

  String _listingType = 'SALE';
  String _selfPlan = 'BASIC';
  String _propertyType = 'APARTMENT';

  DedupSearchResult? _dedupResult;
  String? _selectedMasterId;
  bool _searchingDuplicates = false;

  final List<XFile> _pickedImages = [];
  bool _uploadingImages = false;
  bool _submitting = false;
  String? _errorMessage;
  int _step = 0;

  @override
  void initState() {
    super.initState();
    _agentService = AgentService(ApiClient.instance.dio);
    _listingsService = AgentListingsService(ApiClient.instance.dio);
    _geoService = GeoService(ApiClient.instance.dio);
    _profileFuture = _agentService.me();
  }

  @override
  void dispose() {
    _addressController.dispose();
    _titleController.dispose();
    _descriptionController.dispose();
    _priceController.dispose();
    for (final c in _videoControllers) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _searchDuplicates() async {
    if (!_addressFormKey.currentState!.validate()) return;
    setState(() {
      _searchingDuplicates = true;
      _errorMessage = null;
    });
    try {
      final result = await _listingsService.dedupSearch(
        city: _selectedCity!.name,
        locality: _selectedLocality?.name ?? '',
        address: _addressController.text.trim(),
      );
      setState(() {
        _dedupResult = result;
        _step = 1;
      });
    } on ApiException catch (e) {
      setState(() { _errorMessage = errorMessageFor(e); });
    } finally {
      if (mounted) setState(() { _searchingDuplicates = false; });
    }
  }

  Future<void> _pickImages() async {
    final images = await ImagePicker().pickMultiImage(imageQuality: 85);
    if (images.isEmpty) return;
    setState(() => _pickedImages.addAll(images));
  }

  /// PG / Airbnb is a Rent Out choice: a box ticked before switching to Sell is not sent.
  Map<String, dynamic> _payloadForListingType() {
    final out = _typeValues.toPayload();
    final details = out['typeDetails'];
    if (_listingType != 'RENT' && details is Map) {
      out['typeDetails'] = Map<String, dynamic>.from(details)..remove('usableAsPg')..remove('usableAsAirbnb');
    }
    return out;
  }

  Future<void> _submit() async {
    if (!_detailsFormKey.currentState!.validate()) return;
    if (_dedupResult == null) return;

    setState(() {
      _submitting = true;
      _uploadingImages = true;
      _errorMessage = null;
    });
    try {
      final imageUrls = <String>[];
      final imageTags = <String, String>{};
      for (final image in _pickedImages) {
        final url = await _listingsService.uploadImage(image.path);
        imageUrls.add(url);
        final tag = propertyTypeHasBhk(_propertyType) ? _photoTags[image.path] : null;
        if (tag != null) imageTags[url] = tag;
      }
      setState(() { _uploadingImages = false; });

      final newId = await _listingsService.createListing(
        self: widget.selfPlans != null,
        listingPlan: widget.selfPlans != null ? _selfPlan : null,
        masterPropertyId: _selectedMasterId,
        city: _selectedCity!.name,
        locality: _selectedLocality?.name,
        latitude: _dedupResult!.latitude,
        longitude: _dedupResult!.longitude,
        title: _titleController.text.trim(),
        description: _descriptionController.text.trim(),
        listingType: _listingType,
        propertyType: _propertyType,
        typeFields: _payloadForListingType(),
        price: int.parse(_priceController.text.trim()),
        exactAddress: _addressController.text.trim(),
        videoUrl: _videoControllers
            .map((c) => c.text.trim())
            .where((u) => u.isNotEmpty)
            .join('\n')
            .trim()
            .isEmpty
            ? null
            : _videoControllers
                .map((c) => c.text.trim())
                .where((u) => u.isNotEmpty)
                .join('\n')
                .trim(),
        images: imageUrls,
        imageTags: imageTags,
      );

      if (!mounted) return;
      if (widget.selfPlans != null) {
        Navigator.of(context).pop(newId);
      } else {
        Navigator.of(context).pop(true);
      }
    } on ApiException catch (e) {
      setState(() { _errorMessage = errorMessageFor(e); });
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
          _uploadingImages = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(title: Text(widget.selfPlans != null ? 'Self Property: Sell or Rent Out' : 'New Listing')),
      body: FutureBuilder<AgentProfile>(
        future: _profileFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator(color: AppColors.primary));
          }
          if (snapshot.hasError) {
            return ErrorView(
              message: 'Could not verify your account status.',
              onRetry: () => setState(() { _profileFuture = _agentService.me(); }),
            );
          }
          final profile = snapshot.data!;
          if (!profile.canCreateListings) {
            return Padding(
              padding: const EdgeInsets.all(AppSpacing.lg),
              child: Center(
                child: Text(
                  profile.status != 'APPROVED'
                      ? 'Your channel partner application is still pending admin approval. '
                          'You\'ll be able to create listings once approved.'
                      : 'Activate Prime membership to start creating listings.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ),
            );
          }

          return SafeArea(
            child: ListView(
              padding: const EdgeInsets.all(AppSpacing.screenH),
              children: [
                if (_errorMessage != null) ...[
                  FormErrorBanner(message: _errorMessage!),
                  const SizedBox(height: AppSpacing.md),
                ],
                if (_step == 0) _buildAddressStep(context),
                if (_step == 1) _buildDetailsStep(context),
              ],
            ),
          );
        },
      ),
    );
  }

  /// Money fields that belong with the price rather than among the property details.
  static const _chargeFields = {'maintenanceCharges', 'securityDeposit'};

  Widget _buildAddressStep(BuildContext context) {
    return Form(
      key: _addressFormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          FormSection(
            title: 'Property address',
            subtitle: 'We check this against nearby listings to avoid duplicates.',
            stepNumber: 1,
            children: [
              // The type comes first so the location can ask for what that type needs (society / tower name, pin code).
              PropertyTypeField(
                value: _propertyType,
                onChanged: (v) => setState(() {
                  _propertyType = v;
                  _typeValues.setType(v);
                }),
              ),
              TypeSpecificFields(values: _typeValues, listingType: _listingType, onlyFields: const {'societyName'}),
              CityPickerField(
                geoService: _geoService,
                initialValue: _selectedCity,
                onChanged: (city) => setState(() {
                  _selectedCity = city;
                  _selectedLocality = null;
                }),
                validator: (v) => v == null ? 'City is required' : null,
              ),
              LocalityPickerField(
                key: ValueKey(_selectedCity?.id),
                geoService: _geoService,
                cityId: _selectedCity?.id,
                initialValue: _selectedLocality,
                onChanged: (locality) => setState(() { _selectedLocality = locality; }),
              ),
              TextFormField(
                controller: _addressController,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Full address (house no., street, nearby landmark)'),
                validator: (v) => Validators.required(v, label: 'Address'),
              ),
              TypeSpecificFields(values: _typeValues, listingType: _listingType, onlyFields: const {}, onlyExtras: const {'pinCode'}),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          AppButton(
            label: 'Check for duplicates',
            expand: true,
            loading: _searchingDuplicates,
            onPressed: _searchDuplicates,
          ),
        ],
      ),
    );
  }

  Widget _buildDetailsStep(BuildContext context) {
    final candidates = _dedupResult?.candidates ?? [];
    return Form(
      key: _detailsFormKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (candidates.isNotEmpty) ...[
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.warning.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(color: AppColors.warning.withValues(alpha: 0.2)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Similar properties found nearby. Select one if this is the '
                    'same property, or leave unselected to register it as new.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  RadioGroup<String?>(
                    groupValue: _selectedMasterId,
                    onChanged: (v) => setState(() { _selectedMasterId = v; }),
                    child: Column(
                      children: [
                        ...candidates.map((c) => RadioListTile<String?>(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              title: Text('${c.city}${c.locality != null ? ", ${c.locality}" : ""}'),
                              subtitle: Text('${c.distanceKm.toStringAsFixed(2)} km away'),
                              value: c.masterId,
                            )),
                        const RadioListTile<String?>(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('None of these — new property'),
                          value: null,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
          FormSection(
            title: 'Listing details',
            stepNumber: 2,
            children: [
              TextFormField(
                controller: _titleController,
                decoration: const InputDecoration(labelText: 'Title'),
                validator: (v) => Validators.required(v, label: 'Title'),
              ),
              TextFormField(
                controller: _descriptionController,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Description'),
                validator: (v) => Validators.required(v, label: 'Description'),
              ),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _listingType,
                      decoration: const InputDecoration(labelText: 'Listing type'),
                      items: const [
                        DropdownMenuItem(value: 'SALE', child: Text('For Sale')),
                        DropdownMenuItem(value: 'RENT', child: Text('For Rent')),
                      ],
                      onChanged: (v) => setState(() { _listingType = v!; }),
                    ),
                  ),
                ],
              ),
              TypeSpecificFields(values: _typeValues, price: _priceController, listingType: _listingType, hiddenFields: {..._chargeFields, 'societyName'}, hiddenExtras: const {'pinCode'}),
              if (_dedupResult != null) NearbyPlacesCard(latitude: _dedupResult!.latitude, longitude: _dedupResult!.longitude),
              const SizedBox(height: AppSpacing.sm),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Video Tour URLs (YouTube, Reels, Vimeo)',
                    style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600),
                  ),
                  TextButton.icon(
                    onPressed: () {
                      setState(() {
                        _videoControllers.add(TextEditingController());
                      });
                    },
                    icon: const Icon(Icons.add, size: 16),
                    label: Text('Add Link', style: AppTextStyles.caption),
                  ),
                ],
              ),
              ...List.generate(_videoControllers.length, (index) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                  child: Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          controller: _videoControllers[index],
                          keyboardType: TextInputType.url,
                          decoration: InputDecoration(
                            labelText: 'Video URL #${index + 1} (optional)',
                            hintText: 'https://youtube.com/... or shorts',
                            prefixIcon: const Icon(Icons.video_library_outlined, size: 20),
                          ),
                        ),
                      ),
                      if (_videoControllers.length > 1)
                        IconButton(
                          icon: const Icon(Icons.remove_circle_outline, color: AppColors.error, size: 20),
                          onPressed: () {
                            setState(() {
                              final c = _videoControllers.removeAt(index);
                              c.dispose();
                            });
                          },
                        ),
                    ],
                  ),
                );
              }),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          FormSection(
            title: 'Price & charges',
            stepNumber: 3,
            children: [
              WithAmountWords(controller: _priceController, child: TextFormField(
                controller: _priceController,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: _listingType == 'RENT' ? 'Monthly rent (INR)' : 'Price (INR)',
                  prefixIcon: const Icon(Icons.currency_rupee),
                ),
                validator: (v) => Validators.required(v, label: 'Price'),
              )),
              TypeSpecificFields(values: _typeValues, listingType: _listingType, onlyFields: _chargeFields),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          FormSection(
            title: 'Photos',
            stepNumber: 4,
            children: [
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  for (final img in _pickedImages)
                    PhotoTagTile(
                      key: ValueKey(img.path),
                      image: FileImage(File(img.path)),
                      askRoom: propertyTypeHasBhk(_propertyType),
                      tag: _photoTags[img.path],
                      onTag: (t) => setState(() => _photoTags[img.path] = t),
                      onRemove: () => setState(() {
                        _pickedImages.remove(img);
                        _photoTags.remove(img.path);
                      }),
                    ),
                  InkWell(
                    onTap: _pickImages,
                    borderRadius: BorderRadius.circular(AppRadius.sm),
                    child: Container(
                      width: 72,
                      height: 72,
                      decoration: BoxDecoration(
                        color: AppColors.primaryLight,
                        borderRadius: BorderRadius.circular(AppRadius.sm),
                        border: Border.all(color: AppColors.border),
                      ),
                      child:
                          const Icon(Icons.add_a_photo_outlined, color: AppColors.textSecondary),
                    ),
                  ),
                ],
              ),
            ],
          ),
          if (widget.selfPlans != null) ...[
            const SizedBox(height: AppSpacing.lg),
            Text('Payment plan', style: Theme.of(context).textTheme.titleSmall),
            Text('The property goes live as soon as this plan is paid. No owner or OTP needed.', style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: [
                for (final p in widget.selfPlans!) ...[
                  Expanded(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      onTap: () => setState(() { _selfPlan = p.id; }),
                      child: Container(
                        padding: const EdgeInsets.all(AppSpacing.s12),
                        decoration: BoxDecoration(
                          color: _selfPlan == p.id ? AppColors.primaryLight : AppColors.surface,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          border: Border.all(color: _selfPlan == p.id ? AppColors.primary : AppColors.border),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${p.name} · ₹${p.price}', style: const TextStyle(fontWeight: FontWeight.w800)),
                            Text(p.note, style: Theme.of(context).textTheme.bodySmall),
                          ],
                        ),
                      ),
                    ),
                  ),
                  if (p != widget.selfPlans!.last) const SizedBox(width: AppSpacing.sm),
                ],
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.xl),
          AppButton(
            label: _uploadingImages ? 'Uploading photos...' : widget.selfPlans != null ? 'Save & pay to go live' : 'Submit listing',
            expand: true,
            loading: _submitting,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
