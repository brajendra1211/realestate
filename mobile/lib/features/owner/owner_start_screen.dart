import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/network/api_client.dart';
import '../../core/router/route_paths.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/theme/app_text_styles.dart';
import '../../core/utils/amount_words.dart';
import '../../core/widgets/area_rate.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/location_helper.dart';
import '../../core/utils/property_type_options.dart';
import '../../core/utils/validators.dart';
import '../../core/utils/area_units.dart';
import '../../core/widgets/area_converter.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/gaj_converter.dart';
import '../../core/widgets/place_field.dart';
import '../../core/widgets/property_type_field.dart';
import '../../core/widgets/slide_toggle.dart';
import '../../core/widgets/back_app_bar.dart';
import '../../core/widgets/form_error_banner.dart';
import '../../providers/customer_auth_provider.dart';
import '../../services/otp_service.dart';
import '../../services/owner_service.dart';

/// Sell / Rent Out, step 1: Rent out or Sell, where the property is, name and mobile number (WhatsApp OTP),
/// then the buzzer rings the partners near the property (5 km, 10, 15, then everyone). No plan and no payment
/// here: the partner who accepts visits and fills in everything, and the owner pays only after verification.
class OwnerStartScreen extends StatefulWidget {
  const OwnerStartScreen({super.key, this.initialPurpose, this.city, this.locality, this.placePoint, this.propertyType, this.bhk, this.area, this.price, this.landSize, this.propertyStatus, this.business, this.partnerCode});

  final String? city;
  final String? locality;

  /// The map point of the area chosen from the suggestions on the card before this screen.
  final String? placePoint;
  final String? propertyType;
  final int? bhk;
  final int? area; // size in sq ft (plot, office, shop, warehouse)
  final String? landSize; // e.g. "2 Bigha"
  final int? price;
  final String? business; // Business Setups: Hotel, Hospital, School ...
  final String? propertyStatus; // Sell only: READY_TO_MOVE / UNDER_CONSTRUCTION / NEW_LAUNCH

  /// The partner whose QR the owner scanned.
  final String? partnerCode;

  /// 'RENT' (Rent Out) or 'SELL', preset from the home screen tabs.
  final String? initialPurpose;

  @override
  State<OwnerStartScreen> createState() => _OwnerStartScreenState();
}

class _OwnerStartScreenState extends State<OwnerStartScreen> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  late final OwnerService _service = OwnerService(ApiClient.instance.dio);
  late String _purpose = widget.initialPurpose == 'SELL' ? 'SELL' : 'RENT';
  late final _locality = TextEditingController(text: widget.locality ?? '');
  late final _city = TextEditingController(text: widget.city ?? '');
  late final _place = PlacePick.carried(widget.placePoint, [_locality, _city]);
  late final _price = TextEditingController(text: widget.price?.toString() ?? '');
  late final _area = TextEditingController(text: widget.area?.toString() ?? '');
  late final _business = TextEditingController(text: widget.business ?? '');
  late String _bigha = RegExp(r'([\d.]+)\s*Bigha').firstMatch(widget.landSize ?? '')?.group(1) ?? '';
  late String _acre = RegExp(r'([\d.]+)\s*Acre').firstMatch(widget.landSize ?? '')?.group(1) ?? '';
  late String? _type = kPropertyTypeOptions.any((t) => t.$2 == widget.propertyType) ? widget.propertyType : null;
  late String? _status = kPropertyStatusOptions.any((o) => o.$2 == widget.propertyStatus) ? widget.propertyStatus : null;
  late int? _bhk = widget.bhk != null && widget.bhk! >= 1 && widget.bhk! <= 6 ? widget.bhk : null;

  bool _signedIn = false;
  bool _otpSent = false;
  bool _verified = false;
  String? _proof;
  bool _busy = false;
  int _cooldown = 0;
  Timer? _ticker;
  String? _error;
  bool get _sell => _purpose == 'SELL';

  @override
  void initState() {
    super.initState();
    final auth = context.read<CustomerAuthProvider>();
    // Owners and buyers are already verified: the server takes the number from their account.
    _signedIn = auth.isOwner || auth.isBuyer;
    if (_signedIn) _name.text = auth.name ?? '';
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _name.dispose();
    _phone.dispose();
    _otp.dispose();
    _locality.dispose();
    _city.dispose();
    _price.dispose();
    _area.dispose();
    _business.dispose();
    super.dispose();
  }

  Future<void> _sendOtp() async {
    final bad = Validators.required(_name.text, label: 'Name') ?? Validators.mobile10(_phone.text);
    if (bad != null) {
      setState(() { _error = bad; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _service.sendStartOtp(_phone.text.trim());
      if (!mounted) return;
      setState(() {
        _otpSent = true;
        _cooldown = 30;
      });
      _ticker?.cancel();
      _ticker = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted || _cooldown <= 1) {
          t.cancel();
          if (mounted) setState(() { _cooldown = 0; });
          return;
        }
        setState(() { _cooldown -= 1; });
      });
    } catch (e) {
      if (mounted) setState(() { _error = ownerErrorMessage(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _verifyOtp() async {
    if (_otp.text.trim().length != 6) {
      setState(() { _error = 'Enter the 6-digit OTP.'; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final proof = await OtpService(ApiClient.instance.dio).verifyPhone(_phone.text.trim(), _otp.text.trim());
      if (mounted) {
        setState(() {
          _verified = true;
          _proof = proof;
        });
      }
    } catch (e) {
      if (mounted) setState(() { _error = ownerErrorMessage(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Future<void> _start() async {
    if (_city.text.trim().isEmpty || _type == null) {
      setState(() { _error = 'Please enter the property location and choose the property type.'; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final pos = await getCurrentLocation();
      if (pos == null) {
        setState(() { _error = 'Please turn on location. We use it to find partners near your property.'; });
        return;
      }
      final existing = await _service.startRequest(
        name: _name.text.trim(),
        phone: _phone.text.trim(),
        purpose: _purpose,
        latitude: pos.latitude,
        longitude: pos.longitude,
        phoneProof: _signedIn ? null : _proof,
        city: _city.text.trim(),
        locality: _locality.text.trim(),
        placePoint: _place.point,
        propertyType: _type,
        societyName: _type == 'BUSINESS_SETUP' ? _business.text.trim() : null,
        bhk: propertyTypeHasBhk(_type) ? _bhk : null,
        areaSqft: propertyTypeHasArea(_type) || propertyTypeHasSqftGaj(_type) ? int.tryParse(_area.text) : null,
        landSize: _type == 'LAND' && (_bigha.isNotEmpty || _acre.isNotEmpty) ? '$_bigha Bigha = $_acre Acre' : null,
        expectedPrice: int.tryParse(_price.text),
        propertyStatus: _sell && propertyTypeHasStatus(_type) ? _status : null,
        referredByAgentCode: widget.partnerCode,
      );
      if (!mounted) return;
      await context.read<CustomerAuthProvider>().restoreSession();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(existing ? 'You already have a request for this property. See its status below.' : 'Request saved. See its status below.'),
      ));
      context.go(RoutePaths.ownerStatus);
    } catch (e) {
      if (mounted) {
        final message = ownerErrorMessage(e);
        setState(() {
          _error = message;
          // An account without a mobile number (email login) verifies one here.
          if (message.startsWith('Please verify your mobile')) _signedIn = false;
        });
      }
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  Widget _form() {
    final amount = int.tryParse(_price.text) ?? 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SlideToggle(
          labels: const ['Rent out', 'Sell'],
          index: _purpose == 'SELL' ? 1 : 0,
          onChanged: _busy ? null : (i) => setState(() { _purpose = i == 1 ? 'SELL' : 'RENT'; }),
        ),
        const SizedBox(height: AppSpacing.md),
        PropertyTypeField(value: _type, onChanged: (v) => setState(() { _type = v; })),
        if (_type == 'BUSINESS_SETUP') ...[
          const SizedBox(height: AppSpacing.sm),
          TextField(
            controller: _business,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Business type', hintText: kBusinessTypeHint),
          ),
        ],
        const SizedBox(height: AppSpacing.sm),
        PlaceField(
          controller: _locality,
          pick: _place,
          city: _city,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Sector / Area / Village', hintText: 'e.g. Sector 62'),
        ),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _city, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'City', prefixIcon: Icon(Icons.place))),
        const SizedBox(height: AppSpacing.sm),
        if (propertyTypeUsesAreaConverter(_type)) ...[
          // Any Indian unit; it fills the sq ft box (or bigha / acre for land) the request already sends.
          AreaConverter(
            key: ValueKey('area-$_type'),
            label: _type == 'LAND' ? 'Land area' : 'Total area',
            initialValue: _type == 'LAND' ? (_bigha.isNotEmpty ? _bigha : _acre) : _area.text,
            initialUnit: _type == 'LAND' ? (_bigha.isEmpty && _acre.isNotEmpty ? 'ACRE' : 'BIGHA_UP') : 'SQFT',
            onChanged: (value, unit, sqft) {
              if (_type == 'LAND') {
                _bigha = sqft == null ? '' : areaPlain(areaInUnit(sqft, 'BIGHA_UP'));
                _acre = sqft == null ? '' : areaPlain(areaInUnit(sqft, 'ACRE'));
              } else {
                _area.text = sqft == null ? '' : sqft.round().toString();
              }
            },
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        if (propertyTypeHasSqftGaj(_type)) ...[
          GajConverter(controller: _area, sqftLabel: 'Area in Sq ft', gajLabel: 'Area in Gaj'),
          const SizedBox(height: AppSpacing.sm),
        ],
        AreaRate(
          price: _price,
          area: _area,
          perMonth: !_sell,
          sqft: () => _type == 'LAND' ? (double.tryParse(_bigha) ?? 0) * areaUnitSqft['BIGHA_UP']! : num.tryParse(_area.text) ?? 0,
        ),
        if (_sell && propertyTypeHasStatus(_type)) ...[
          DropdownButtonFormField<String?>(
            initialValue: _status,
            isExpanded: true,
            borderRadius: BorderRadius.circular(AppRadius.md),
            decoration: const InputDecoration(labelText: 'Property status'),
            items: [
              const DropdownMenuItem(value: null, child: Text('Select')),
              for (final o in kPropertyStatusOptions) DropdownMenuItem(value: o.$2, child: Text(o.$1)),
            ],
            onChanged: _busy ? null : (v) => setState(() { _status = v; }),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        Row(
          children: [
            if (propertyTypeHasBhk(_type)) ...[
              Expanded(
                child: DropdownButtonFormField<int?>(
                  initialValue: _bhk,
                  isExpanded: true,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  decoration: const InputDecoration(labelText: 'BHK'),
                  items: const [
                    DropdownMenuItem(value: null, child: Text('Select')),
                    DropdownMenuItem(value: 1, child: Text('1 BHK')),
                    DropdownMenuItem(value: 2, child: Text('2 BHK')),
                    DropdownMenuItem(value: 3, child: Text('3 BHK')),
                    DropdownMenuItem(value: 4, child: Text('4 BHK')),
                    DropdownMenuItem(value: 5, child: Text('5 BHK')),
                    DropdownMenuItem(value: 6, child: Text('6+ BHK')),
                  ],
                  onChanged: (v) => setState(() { _bhk = v; }),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
            ],
            if (propertyTypeHasArea(_type) && !propertyTypeShowsGaj(_type) && !propertyTypeUsesAreaConverter(_type) && !propertyTypeHasSqftGaj(_type)) ...[
              Expanded(
                child: TextField(
                  controller: _area,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(8)],
                  decoration: const InputDecoration(labelText: 'Size', suffixText: 'sq ft'),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
            ],
            Expanded(
              child: TextField(
                controller: _price,
                onChanged: (_) => setState(() {}),
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                decoration: InputDecoration(labelText: _sell ? 'Expected price' : 'Expected rent / month', prefixText: '₹ '),
              ),
            ),
          ],
        ),
        if (amount > 0)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.sm),
            child: Text(
              '${Formatters.price(amount)} = ${amountInWords(amount)}${_sell ? '' : ' per month'}',
              style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final ready = _signedIn || _verified;
    return Scaffold(
      appBar: BackAppBar(title: Text(_sell ? 'Sell your property' : 'Rent out your property')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            _form(),
            const SizedBox(height: AppSpacing.md),
            Text(
              _signedIn
                  ? 'Tap start and we will ring partners near your property.'
                  : 'Enter your name and mobile number. We will send an OTP on WhatsApp, then ring the partners near your property.',
              style: AppTextStyles.body,
            ),
            const SizedBox(height: AppSpacing.md),
            if (_error != null) ...[FormErrorBanner(message: _error!), const SizedBox(height: AppSpacing.md)],
            if (!_signedIn) ...[
              TextField(
                controller: _name,
                enabled: !_verified,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(labelText: 'Your name'),
              ),
              const SizedBox(height: AppSpacing.md),
              TextField(
                controller: _phone,
                enabled: !_verified,
                keyboardType: TextInputType.phone,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
                decoration: InputDecoration(labelText: 'Mobile number', prefixText: '+91 ', suffixIcon: _verified ? const Icon(Icons.verified, color: AppColors.success) : null),
              ),
              const SizedBox(height: AppSpacing.md),
              if (!_verified && !_otpSent)
                AppButton(label: 'Send OTP on WhatsApp', icon: Icons.sms_outlined, loading: _busy, expand: true, onPressed: _busy ? null : _sendOtp)
              else if (!_verified) ...[
                TextField(
                  controller: _otp,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
                  decoration: const InputDecoration(labelText: 'OTP', counterText: ''),
                ),
                const SizedBox(height: AppSpacing.sm),
                AppButton(label: 'Verify OTP', icon: Icons.verified_outlined, loading: _busy, expand: true, onPressed: _busy ? null : _verifyOtp),
                TextButton(
                  onPressed: _busy || _cooldown > 0 ? null : _sendOtp,
                  child: Text(_cooldown > 0 ? 'Resend OTP in ${_cooldown}s' : 'Resend OTP'),
                ),
              ] else
                Text('Number verified.', style: AppTextStyles.body.copyWith(color: AppColors.success, fontWeight: FontWeight.w700)),
              const SizedBox(height: AppSpacing.md),
            ],
            AppButton(
              label: _sell ? 'Start selling' : 'Start renting out',
              icon: Icons.add_home_work_rounded,
              loading: _busy && ready,
              expand: true,
              onPressed: ready && !_busy ? _start : null,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              'What happens next: a verified partner within 5 km is buzzed, then 10 km, 15 km and then every partner. The first to accept visits you, adds all the property details and verifies with your OTP. You pay only after that, and ${_sell ? 'our team lists your property' : 'your property goes live'}.',
              style: AppTextStyles.caption,
            ),
          ],
        ),
      ),
    );
  }
}
