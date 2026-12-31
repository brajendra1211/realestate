import 'package:flutter/material.dart';

import '../../services/places_service.dart';
import '../utils/validators.dart';
import '../theme/app_spacing.dart';
import 'place_field.dart';

/// A property's address in one form: the location searched on Google and the address typed by hand.
class PropertyAddress {
  /// [locality] and [city] are what is already known about the property; [saved] is its address when it is edited.
  PropertyAddress({String locality = '', String city = '', String saved = ''})
      : typed = TextEditingController(text: saved),
        _savedPlace = saved.isEmpty ? null : [locality, city].where((t) => t.isNotEmpty).join(', '),
        location = TextEditingController(text: [locality, city].where((t) => t.isNotEmpty).join(', ')),
        _city = TextEditingController(text: city),
        _area = TextEditingController(text: locality);

  final TextEditingController location;
  final TextEditingController typed;

  /// The location a saved address started with: until another is chosen, the address already has it.
  final String? _savedPlace;
  final TextEditingController _city;
  final TextEditingController _area;
  final _pick = PlacePick();

  String get city => _city.text.trim();

  /// The area Google names; without one, the first words of the location ("Rampur" in Rampur is no area).
  String get locality {
    if (_area.text.trim().isNotEmpty) return _area.text.trim();
    final name = location.text.split(',').first.trim();
    return name == city ? '' : name;
  }

  /// "lat,lng" of the chosen location, null when it was only typed.
  String? get point => _pick.point;

  /// The one address that is saved, the same as joinAddress on the website.
  String get full {
    final own = typed.text.trim().replaceFirst(RegExp(r'[\s,]+$'), '');
    final place = location.text.trim();
    if (place == _savedPlace) return own;
    if (own.isEmpty || place.isEmpty) return own + place;
    return own.toLowerCase().contains(place.toLowerCase()) ? own : '$own, $place';
  }

  void dispose() {
    for (final c in [location, typed, _city, _area]) {
      c.dispose();
    }
  }
}

/// The two boxes of a [PropertyAddress]. The city is asked only when no location was chosen from the list.
class PropertyAddressFields extends StatefulWidget {
  const PropertyAddressFields({super.key, required this.value, this.near, this.onPlace});

  final PropertyAddress value;

  /// The city, when it is already known: it is then not asked, and the search stays there.
  final String? near;
  final ValueChanged<Place>? onPlace;

  @override
  State<PropertyAddressFields> createState() => _PropertyAddressFieldsState();
}

class _PropertyAddressFieldsState extends State<PropertyAddressFields> {
  late String _last = widget.value.location.text;
  bool _askCity = false;

  @override
  void initState() {
    super.initState();
    widget.value.location.addListener(_onLocation);
  }

  @override
  void dispose() {
    widget.value.location.removeListener(_onLocation);
    super.dispose();
  }

  /// Other words than the chosen place: its city and area no longer hold.
  void _onLocation() {
    final v = widget.value;
    if (v.location.text == _last) return;
    _last = v.location.text;
    if (v.point != null) return;
    if (!_askCity && widget.near == null) v._city.clear();
    v._area.clear();
  }

  String? _checkLocation(String? text) {
    final empty = Validators.required(text, label: 'Location');
    if (empty != null || widget.near != null || widget.value.city.isNotEmpty) return empty;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _askCity = true);
    });
    return 'Choose the location from the list, or type its city below';
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PlaceField(
          controller: v.location,
          pick: v._pick,
          whole: true,
          near: widget.near,
          city: widget.near == null ? v._city : null,
          area: v._area,
          onPlace: widget.onPlace,
          foundText: 'Location found.',
          decoration: const InputDecoration(labelText: 'Property location', hintText: 'Search society, sector or area'),
          validator: _checkLocation,
        ),
        if (_askCity) ...[
          const SizedBox(height: AppSpacing.md),
          TextFormField(
            controller: v._city,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'City'),
            validator: (t) => Validators.required(t, label: 'City'),
          ),
        ],
        const SizedBox(height: AppSpacing.md),
        TextFormField(
          controller: v.typed,
          minLines: 2,
          maxLines: 4,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Full address', hintText: 'Flat / house no., floor, tower, landmark'),
          validator: (t) => Validators.required(t, label: 'Full address'),
        ),
      ],
    );
  }
}
