import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/payments/razorpay_checkout.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/area_units.dart';
import '../../../core/utils/budget_options.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/input_formats.dart';
import '../../../core/utils/location_helper.dart';
import '../../../core/utils/property_type_options.dart';
import '../../../core/utils/property_type_spec.dart';
import '../../../core/widgets/property_type_sections.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/area_converter.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/place_field.dart';
import '../../../core/widgets/type_specific_fields.dart';
import '../../../providers/customer_auth_provider.dart';
import '../../../services/buyer_dispatch_service.dart';

/// "Post my Buy requirement" and "Post my Rent requirement": one form, no login page. The mobile number is verified
/// by OTP right here, which signs the customer in.
/// Both are paid every time. Buy goes to the company's Buy desk; Rent reaches partners as a Daily Task (no buzzer).
class BuyRequirementScreen extends StatefulWidget {
  const BuyRequirementScreen({super.key, this.rent = false, this.initialPropertyType, this.initialMin, this.initialMax});
  final bool rent;
  final String? initialPropertyType;
  final int? initialMin;
  final int? initialMax;

  @override
  State<BuyRequirementScreen> createState() => _BuyRequirementScreenState();
}

class _BuyRequirementScreenState extends State<BuyRequirementScreen> {
  late final BuyerDispatchService _service = BuyerDispatchService(ApiClient.instance.dio);
  final _name = TextEditingController();
  final _city = TextEditingController();
  final _locality = TextEditingController();
  final _society = TextEditingController();
  final _place = PlacePick();
  final _size = TextEditingController();
  final _notes = TextEditingController();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  final _fields = TypeFieldsValues();
  bool _otpSent = false;
  bool _otpBusy = false;
  int? _fee;
  // A payment already made whose requirement was not saved yet (network dropped): submitting again must not charge twice.
  RazorpayResult? _paid;
  late String? _propertyType = propertyTypeChoice(widget.initialPropertyType);
  late bool _rent = widget.rent;
  late int? _min = widget.initialMin;
  late int? _max = widget.initialMax;
  int? _bhk;
  String? _buyingFor;
  String? _timeline;
  String? _loan;
  String? _furnishing;
  String? _parking;
  String? _contactTime;
  bool _busy = false;
  bool _done = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final known = context.read<CustomerAuthProvider>();
    if (known.isBuyer && known.name != null && known.name != 'Buyer') _name.text = known.name!;
    if (_propertyType != null) _fields.setType(_propertyType!);
    _loadFee();
  }

  Future<void> _loadFee() async {
    try {
      final fee = await _service.fee();
      if (mounted) setState(() { _fee = fee; });
    } on ApiException catch (_) {
      // The button just shows no amount; Razorpay shows it before paying.
    }
  }

  String _message(ApiException e) => e.code.contains(' ') ? e.code : errorMessageFor(e);

  Future<void> _sendOtp() async {
    final bad = Validators.required(_name.text, label: 'Name') ?? Validators.mobile10(_phone.text);
    if (bad != null) {
      setState(() => _error = bad);
      return;
    }
    setState(() { _otpBusy = true; _error = null; });
    try {
      await context.read<CustomerAuthProvider>().requestOtpFor('buyer', _phone.text.trim());
      if (mounted) setState(() => _otpSent = true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = _message(e));
    } finally {
      if (mounted) setState(() => _otpBusy = false);
    }
  }

  Future<void> _verifyOtp() async {
    if (_otp.text.trim().length != 6) {
      setState(() => _error = 'Enter the 6-digit OTP.');
      return;
    }
    setState(() { _otpBusy = true; _error = null; });
    try {
      await context.read<CustomerAuthProvider>().verifyOtpFor(panel: 'buyer', identifier: _phone.text.trim(), otp: _otp.text.trim(), name: _name.text.trim());
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.code == 'invalid_otp' ? 'That OTP is not correct or has expired.' : _message(e));
    } finally {
      if (mounted) setState(() => _otpBusy = false);
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _city, _locality, _society, _size, _notes, _phone, _otp]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _error = 'Please enter your name.');
      return;
    }
    final auth = context.read<CustomerAuthProvider>();
    if (!auth.isBuyer) {
      setState(() => _error = 'Please verify your mobile number first.');
      return;
    }
    final needsPhone = (auth.phone ?? '').isEmpty;
    if (needsPhone && Validators.mobile10(_phone.text) != null) {
      setState(() => _error = Validators.mobile10(_phone.text));
      return;
    }
    if (_city.text.trim().isEmpty) {
      setState(() => _error = 'Please tell us the city you want to ${_rent ? 'rent' : 'buy'} in.');
      return;
    }
    final phone = needsPhone ? _phone.text.trim() : null;
    setState(() { _busy = true; _error = null; });
    try {
      final form = _rent ? await _rentForm(phone) : _buyForm(phone);
      _paid ??= await _service.payForRequirement(form, rent: _rent);
      if (_paid == null) {
        if (mounted) setState(() { _busy = false; _error = 'Payment was not completed.'; });
        return;
      }
      await _service.saveRequirement(form, _paid!, rent: _rent);
      _paid = null;
      if (mounted) setState(() { _done = true; _busy = false; });
    } on ApiException catch (e) {
      if (mounted) setState(() { _busy = false; _error = _message(e); });
    }
  }

  Map<String, dynamic> _buyForm(String? phone) => {
        'name': _name.text.trim(),
        if (phone != null) 'phone': phone,
        'city': _city.text.trim(),
        'locality': _locality.text.trim(),
        'society': _society.text.trim(),
        'propertyType': _propertyType,
        'bhk': propertyTypeHasBhk(_propertyType) ? _bhk : null,
        'budgetMin': _min,
        'budgetMax': _max,
        'budgetLabel': budgetLabelFor(_min, _max, rent: false),
        'size': _size.text.trim(),
        'buyingFor': _buyingFor,
        'timeline': _timeline,
        'loan': _loan,
        'furnishing': propertyTypeHasBhk(_propertyType) ? _furnishing : null,
        'parking': _parking,
        'contactTime': _contactTime,
        'notes': _notes.text.trim(),
      };

  Future<Map<String, dynamic>> _rentForm(String? phone) async {
    final position = await getCurrentLocation();
    return {
      'name': _name.text.trim(),
      if (phone != null) 'phone': phone,
      'city': _city.text.trim(),
      'locality': _locality.text.trim(),
      'society': _society.text.trim(),
      'placePoint': ?_place.point,
      'propertyType': _propertyType,
      if (_propertyType != null) 'fields': _fields.toPayload(),
      'budgetMin': _min,
      'budgetMax': _max,
      'budgetLabel': budgetLabelFor(_min, _max, rent: true),
      'timeline': _timeline,
      'contactTime': _contactTime,
      'notes': _notes.text.trim(),
      if (position != null) 'latitude': position.latitude,
      if (position != null) 'longitude': position.longitude,
    };
  }

  Widget _gap() => const SizedBox(height: AppSpacing.md);

  Widget _choice(String label, List<(String, String)> options, String? value, void Function(String?) set) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.xs,
          children: [
            for (final o in options)
              ChoiceChip(
                label: Text(o.$2),
                selected: value == o.$1,
                onSelected: (on) => setState(() => set(on ? o.$1 : null)),
              ),
          ],
        ),
      ],
    );
  }

  Widget _budgetField(String label, int? value, void Function(int?) set, bool Function(int) allowed) {
    final options = budgetSteps(rent: _rent).where(allowed).toList();
    return DropdownButtonFormField<int?>(
      key: ValueKey('$label-$value-${options.length}'),
      initialValue: options.contains(value) ? value : null,
      isExpanded: true,
      decoration: InputDecoration(labelText: _rent ? '$label rent / month' : '$label budget'),
      items: [
        DropdownMenuItem<int?>(value: null, child: Text(label == 'Min' ? 'No min' : 'No max')),
        for (final o in options) DropdownMenuItem<int?>(value: o, child: Text(formatBudget(o, rent: _rent))),
      ],
      onChanged: (v) => setState(() { set(v); }),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: BackAppBar(
        title: const Text('Post my requirement'),
        actions: [
          if (context.watch<CustomerAuthProvider>().isBuyer)
            IconButton(icon: const Icon(Icons.receipt_long_outlined), tooltip: 'My requirements', onPressed: () => context.push(RoutePaths.buyerMyRequirements)),
        ],
      ),
      body: SafeArea(child: _done ? _success(context) : _form(context)),
    );
  }

  Widget _success(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.screenH),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 64, color: AppColors.success),
            const SizedBox(height: AppSpacing.lg),
            Text('Requirement registered', style: Theme.of(context).textTheme.headlineMedium, textAlign: TextAlign.center),
            const SizedBox(height: AppSpacing.sm),
            Text(
              _rent
                  ? 'Payment received. A verified partner near the area will call you.'
                  : 'Payment received. Our team will contact you within 24 to 48 hours with the best verified options.',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.xl),
            AppButton(label: 'Done', onPressed: () => Navigator.of(context).pop()),
            TextButton(onPressed: () => context.push(RoutePaths.buyerMyRequirements), child: const Text('See my requirements')),
          ],
        ),
      ),
    );
  }

  /// Name is above; here the mobile number and its OTP. A signed-in buyer skips it.
  List<Widget> _numberStep(BuildContext context, CustomerAuthProvider auth) {
    final signedIn = auth.isBuyer;
    final number = auth.phone ?? '';
    if (signedIn && number.isNotEmpty) {
      return [
        const SizedBox(height: AppSpacing.sm),
        Text('Mobile number verified: $number', style: AppTextStyles.body.copyWith(color: AppColors.success, fontWeight: FontWeight.w700)),
      ];
    }
    return [
      const SizedBox(height: AppSpacing.sm),
      TextField(
        controller: _phone,
        keyboardType: TextInputType.phone,
        inputFormatters: phoneFormatters,
        decoration: const InputDecoration(labelText: 'Mobile number *', prefixIcon: Icon(Icons.call_outlined)),
      ),
      if (!signedIn) ...[
        const SizedBox(height: AppSpacing.sm),
        if (_otpSent) ...[
          TextField(controller: _otp, keyboardType: TextInputType.number, maxLength: 6, decoration: const InputDecoration(labelText: 'OTP', counterText: '')),
          const SizedBox(height: AppSpacing.sm),
          AppButton(label: 'Verify OTP', icon: Icons.verified_outlined, expand: true, loading: _otpBusy, onPressed: _otpBusy ? null : _verifyOtp),
          TextButton(onPressed: _otpBusy ? null : _sendOtp, child: const Text('Send the OTP again')),
        ] else
          AppButton(label: 'Send OTP on WhatsApp', icon: Icons.sms_outlined, expand: true, loading: _otpBusy, onPressed: _otpBusy ? null : _sendOtp),
      ],
    ];
  }

  Widget _form(BuildContext context) {
    // Rent asks BHK, size and furnishing through the type's own fields below.
    final hasBhk = !_rent && propertyTypeHasBhk(_propertyType);
    final auth = context.watch<CustomerAuthProvider>();
    return ListView(
      padding: const EdgeInsets.all(AppSpacing.screenH),
      children: [
        Text(
          _rent
              ? 'Tell us what you want on rent. A verified partner near the area calls you. A small fee is paid for each requirement.'
              : 'Tell us what you want to buy. The more you share, the better the options we find. A small fee is paid for each requirement.',
          style: Theme.of(context).textTheme.bodyMedium,
        ),
        _gap(),
        Row(
          children: [
            for (final (label, rent) in const [('Take on rent', true), ('Buy', false)]) ...[
              if (!rent) const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: AppButton(
                  label: label,
                  expand: true,
                  variant: _rent == rent ? AppButtonVariant.primary : AppButtonVariant.secondary,
                  // A payment already made belongs to the kind it was made for.
                  onPressed: _busy || _paid != null || _rent == rent
                      ? (_rent == rent ? () {} : null)
                      : () => setState(() {
                            _rent = rent;
                            // Budgets and dates are other lists for the other kind.
                            _min = _max = null;
                            _timeline = null;
                            _error = null;
                          }),
                ),
              ),
            ],
          ],
        ),
        _gap(),
        TextField(controller: _name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Your name *', prefixIcon: Icon(Icons.person_outline))),
        ..._numberStep(context, auth),
        _gap(),
        Text('Where', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        PlaceField(controller: _locality, pick: _place, city: _city, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Area / sector / locality', hintText: 'e.g. Sector 62')),
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _city, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'City *')),
        const SizedBox(height: AppSpacing.sm),
        PlaceField(controller: _society, pick: _place, city: _city, area: _locality, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Society / project (if you have one in mind)')),
        _gap(),
        Text('What', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        DropdownButtonFormField<String?>(
          initialValue: _propertyType,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Property type'),
          items: propertyTypeDropdownItems(anyLabel: 'Any type'),
          // A size typed for another type does not carry over into the converter's units.
          onChanged: (v) => setState(() {
            _propertyType = v;
            _size.clear();
            if (v != null) _fields.setType(v);
          }),
        ),
        if (hasBhk) ...[
          const SizedBox(height: AppSpacing.sm),
          DropdownButtonFormField<int?>(
            initialValue: _bhk,
            decoration: const InputDecoration(labelText: 'BHK'),
            items: const [
              DropdownMenuItem(value: null, child: Text('Any BHK')),
              DropdownMenuItem(value: 1, child: Text('1 BHK')),
              DropdownMenuItem(value: 2, child: Text('2 BHK')),
              DropdownMenuItem(value: 3, child: Text('3 BHK')),
              DropdownMenuItem(value: 4, child: Text('4 BHK')),
              DropdownMenuItem(value: 5, child: Text('5 BHK')),
              DropdownMenuItem(value: 6, child: Text('6+ BHK')),
            ],
            onChanged: (v) => setState(() { _bhk = v; }),
          ),
        ],
        const SizedBox(height: AppSpacing.sm),
        if (_rent) ...[
          if (_propertyType != null)
            TypeSpecificFields(
              values: _fields,
              noDefaults: true,
              hiddenFields: const {'societyName', 'securityDeposit', 'maintenanceCharges', 'bachelorFriendly'},
              hiddenExtras: const {'usableAsPg', 'usableAsAirbnb', 'propertyStatus', 'pinCode'},
            ),
        ] else if (propertyTypeUsesAreaConverter(_propertyType))
          // Plots and land: any Indian unit; the lead carries it with its sq ft so every agent can read it.
          AreaConverter(
            key: ValueKey('buy-area-$_propertyType'),
            label: 'Size wanted',
            initialUnit: _propertyType == 'LAND' ? 'BIGHA_UP' : 'SQFT',
            onChanged: (value, unit, sqft) {
              final label = areaUnitOptions.firstWhere((o) => o.value == unit).label;
              _size.text = sqft == null ? '' : unit == 'SQFT' ? '${formatArea(sqft)} sq ft' : '$value $label = ${formatArea(sqft.roundToDouble())} sq ft';
            },
          )
        else
          TextField(controller: _size, decoration: const InputDecoration(labelText: 'Size wanted (e.g. 1200 sq ft or 200 gaj)')),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(child: _budgetField('Min', _min, (v) => _min = v, (o) => _max == null || o < _max!)),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: _budgetField('Max', _max, (v) => _max = v, (o) => _min == null || o > _min!)),
          ],
        ),
        if (_rent) ...[
          _gap(),
          _choice(
            'When do you want to move in',
            const [('IMMEDIATE', 'Immediately'), ('15_DAYS', 'Within 15 days'), ('1_MONTH', 'Within 1 month'), ('EXPLORING', 'Just exploring')],
            _timeline,
            (v) => _timeline = v,
          ),
        ] else ...[
          _gap(),
          _choice('Buying for', const [('SELF_USE', 'Self use'), ('INVESTMENT', 'Investment')], _buyingFor, (v) => _buyingFor = v),
          _gap(),
          _choice(
            'When do you want to buy',
            const [('IMMEDIATE', 'Immediately'), ('1_MONTH', 'Within 1 month'), ('3_MONTHS', '1 to 3 months'), ('6_MONTHS', '3 to 6 months'), ('EXPLORING', 'Just exploring')],
            _timeline,
            (v) => _timeline = v,
          ),
          _gap(),
          _choice('Will you take a home loan', const [('YES', 'Yes'), ('NO', 'No')], _loan, (v) => _loan = v),
          if (hasBhk) ...[
            _gap(),
            _choice(
              'Furnishing',
              const [('ANY', 'Any'), ('FURNISHED', 'Furnished'), ('SEMI_FURNISHED', 'Semi-furnished'), ('UNFURNISHED', 'Unfurnished')],
              _furnishing,
              (v) => _furnishing = v,
            ),
          ],
          _gap(),
          _choice('Parking', const [('YES', 'Needed'), ('NO', 'Not needed')], _parking, (v) => _parking = v),
        ],
        _gap(),
        _choice(
          'Best time to call you',
          const [('MORNING', 'Morning'), ('AFTERNOON', 'Afternoon'), ('EVENING', 'Evening'), ('ANYTIME', 'Anytime')],
          _contactTime,
          (v) => _contactTime = v,
        ),
        _gap(),
        TextField(
          controller: _notes,
          maxLines: 3,
          decoration: const InputDecoration(labelText: 'Anything else you need (floor, facing, near a school...)', alignLabelWithHint: true),
        ),
        if (_error != null) ...[
          _gap(),
          Text(_error!, style: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w600)),
        ],
        const SizedBox(height: AppSpacing.lg),
        AppButton(
          label: _paid != null ? 'Submit requirement' : (_fee == null ? 'Pay & submit' : 'Pay ₹$_fee & submit'),
          loading: _busy,
          expand: true,
          onPressed: _busy ? null : _submit,
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          _rent ? 'Every requirement is paid separately.' : 'Every requirement is paid separately. Our team contacts you within 24 to 48 hours.',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }
}
