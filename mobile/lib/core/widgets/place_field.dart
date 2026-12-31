import 'package:flutter/material.dart';

import '../../services/places_service.dart';
import '../network/api_client.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// What was chosen from the address list in one form. Every [PlaceField] of the form shares it.
class PlacePick {
  PlacePick();

  /// A choice made on the screen before this one, whose words are already in [boxes].
  PlacePick.carried(this._point, List<TextEditingController> boxes) : _filled = [if (_point != null) for (final b in boxes) (b, b.text)];

  String? _point;
  List<(TextEditingController, String)> _filled = const [];

  /// The city and area a choice filled in: the next choice may replace them, and this city does not limit the next search.
  String _city = '';
  String _area = '';

  /// The map point ("lat,lng") while the boxes still say what was chosen; null once somebody typed something else,
  /// and the server then looks the typed address up.
  String? get point => _filled.every((f) => f.$1.text.contains(f.$2)) ? _point : null;

  /// The city was changed by hand in a picker.
  void clear() => _point = null;

  bool _covers(TextEditingController box) => _filled.any((f) => f.$1 == box && box.text.contains(f.$2));
}

/// An address box with Google's suggestions under it. Choosing one also fills [city] and [area] and sets the map point
/// in [pick]. With [whole] the full address stays in this box; without it only the place's own name (an area, a society).
class PlaceField extends StatefulWidget {
  const PlaceField({
    super.key,
    required this.controller,
    required this.pick,
    required this.decoration,
    this.whole = false,
    this.foundText = 'Location found. Add the flat, house or shop number if it is missing.',
    this.city,
    this.area,
    this.near,
    this.onPlace,
    this.validator,
    this.textCapitalization = TextCapitalization.none,
  });

  final TextEditingController controller;
  final PlacePick pick;
  final InputDecoration decoration;
  final bool whole;

  /// Shown under a [whole] box once a place is chosen.
  final String foundText;
  final TextEditingController? city;
  final TextEditingController? area;

  /// The city to search in, for forms without a city text box.
  final String? near;

  /// For forms that keep the city, area or pin code somewhere else than in a text box.
  final ValueChanged<Place>? onPlace;
  final FormFieldValidator<String>? validator;
  final TextCapitalization textCapitalization;

  @override
  State<PlaceField> createState() => _PlaceFieldState();
}

class _PlaceFieldState extends State<PlaceField> {
  late final PlacesService _service = PlacesService(ApiClient.instance.dio);
  final _focus = FocusNode();
  String _asked = '';
  Future<List<PlaceSuggestion>> _found = Future.value(const []);

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  /// Called on every change of the box, also when only the cursor moved: the same words are never asked twice.
  Future<List<PlaceSuggestion>> _suggest(TextEditingValue value) {
    final text = value.text.trim();
    if (text == _asked) return _found;
    _asked = text;
    // Without focus the words came from a choice in another box, not from typing.
    final search = _focus.hasFocus && text.length >= 3 && !widget.pick._covers(widget.controller);
    return _found = search ? _ask(text) : Future.value(const []);
  }

  Future<List<PlaceSuggestion>> _ask(String text) async {
    await Future<void>.delayed(const Duration(milliseconds: 300));
    if (!mounted || text != _asked) return const [];
    final typedCity = widget.city?.text ?? '';
    return _service.suggest(text, city: widget.near ?? (typedCity == widget.pick._city ? '' : typedCity));
  }

  Future<void> _choose(PlaceSuggestion s) async {
    final box = widget.controller;
    final pick = widget.pick;
    pick
      .._point = null
      .._filled = [(box, s.main)];
    final place = await _service.find(s.id);
    if (!mounted || place == null || !pick._covers(box)) return;

    void fill(TextEditingController? other, String words, String before) {
      if (other == null || (words.isEmpty && other.text != before)) return;
      other.text = words;
      pick._filled = [...pick._filled, (other, words)];
    }

    fill(widget.city, place.city, pick._city);
    fill(widget.area, place.area, pick._area);
    pick
      .._city = place.city
      .._area = place.area
      .._point = place.point;
    if (widget.whole && place.pincode.isNotEmpty && !box.text.contains(place.pincode)) {
      box.value = box.value.copyWith(text: '${box.text} ${place.pincode}');
    }
    widget.onPlace?.call(place);
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final found = widget.whole && widget.pick.point != null && widget.pick._covers(widget.controller);
    return RawAutocomplete<PlaceSuggestion>(
      textEditingController: widget.controller,
      focusNode: _focus,
      optionsBuilder: _suggest,
      displayStringForOption: (s) => widget.whole && s.secondary.isNotEmpty ? '${s.main}, ${s.secondary}' : s.main,
      onSelected: _choose,
      fieldViewBuilder: (context, controller, focusNode, _) => TextFormField(
        controller: controller,
        focusNode: focusNode,
        minLines: 1,
        maxLines: widget.whole ? 3 : 1,
        textCapitalization: widget.textCapitalization,
        // Scrolls the box up far enough for the list to fit between it and the keyboard.
        scrollPadding: const EdgeInsets.fromLTRB(20, 20, 20, 300),
        decoration: found
            ? widget.decoration.copyWith(helperText: widget.foundText, helperMaxLines: 2)
            : widget.decoration,
        validator: widget.validator,
      ),
      optionsViewBuilder: (context, onSelected, options) => Material(
        elevation: 6,
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 290),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Flexible(
                child: ListView.builder(
                  padding: EdgeInsets.zero,
                  shrinkWrap: true,
                  itemCount: options.length,
                  itemBuilder: (context, i) {
                    final s = options.elementAt(i);
                    return ListTile(
                      dense: true,
                      minLeadingWidth: 20,
                      leading: const Icon(Icons.place, color: AppColors.primary, size: 20),
                      title: Text(s.main, style: AppTextStyles.bodyBold),
                      subtitle: s.secondary.isEmpty ? null : Text(s.secondary, maxLines: 2, overflow: TextOverflow.ellipsis),
                      onTap: () => onSelected(s),
                    );
                  },
                ),
              ),
              const Divider(height: 1, color: AppColors.border),
              // Google's rule: this name, unchanged and at least 12sp, next to its suggestions.
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: AppSpacing.s12, vertical: 6),
                child: Text('Google Maps', textAlign: TextAlign.right, style: TextStyle(fontSize: 12, color: AppColors.textSecondary)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
