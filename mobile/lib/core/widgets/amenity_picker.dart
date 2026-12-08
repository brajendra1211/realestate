import 'package:flutter/material.dart';

import '../network/api_client.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

typedef AmenityOption = ({String name, String icon});
typedef AmenityOptions = ({List<AmenityOption> amenities, List<AmenityOption> rooms});

Future<AmenityOptions> fetchAmenityOptions(String propertyType) async {
  final res = await ApiClient.instance.dio.get('/api/amenities', queryParameters: {'type': propertyType});
  List<AmenityOption> read(String key) => [
        for (final a in (res.data[key] as List<dynamic>? ?? [])) (name: a['name'] as String, icon: a['icon'] as String? ?? ''),
      ];
  return (amenities: read('amenities'), rooms: read('rooms'));
}

/// Amenity checkboxes, as on the website: the admin's list narrowed to the property type.
/// The ticked names are kept in [selected].
class AmenityPicker extends StatefulWidget {
  const AmenityPicker({super.key, required this.propertyType, required this.selected, this.load = fetchAmenityOptions});

  final String propertyType;
  final Set<String> selected;
  final Future<AmenityOptions> Function(String propertyType) load;

  @override
  State<AmenityPicker> createState() => _AmenityPickerState();
}

class _AmenityPickerState extends State<AmenityPicker> {
  AmenityOptions? _options;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(AmenityPicker old) {
    super.didUpdateWidget(old);
    if (old.propertyType != widget.propertyType) _load();
  }

  Future<void> _load() async {
    final type = widget.propertyType;
    setState(() {
      _options = null;
      _failed = false;
    });
    try {
      final options = await widget.load(type);
      if (!mounted || type != widget.propertyType) return;
      // A tick that does not belong to this type is not saved.
      final names = {for (final a in [...options.amenities, ...options.rooms]) a.name};
      widget.selected.removeWhere((n) => !names.contains(n));
      setState(() => _options = options);
    } catch (_) {
      if (mounted && type == widget.propertyType) setState(() => _failed = true);
    }
  }

  Widget _grid(List<AmenityOption> options) => LayoutBuilder(
        builder: (context, box) => Wrap(
          children: [
            for (final a in options)
              SizedBox(
                width: box.maxWidth / 2,
                child: InkWell(
                  onTap: () => setState(() => widget.selected.contains(a.name) ? widget.selected.remove(a.name) : widget.selected.add(a.name)),
                  child: Row(
                    children: [
                      Checkbox(
                        value: widget.selected.contains(a.name),
                        visualDensity: VisualDensity.compact,
                        onChanged: (on) => setState(() => on == true ? widget.selected.add(a.name) : widget.selected.remove(a.name)),
                      ),
                      Expanded(child: Text('${a.icon} ${a.name}', style: AppTextStyles.caption)),
                    ],
                  ),
                ),
              ),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final options = _options;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Amenities', style: AppTextStyles.bodyBold),
        const SizedBox(height: AppSpacing.xs),
        if (_failed)
          TextButton(onPressed: _load, child: const Text('Could not load amenities. Tap to try again'))
        else if (options == null)
          const LinearProgressIndicator()
        else if (options.amenities.isEmpty)
          Text('No amenities set up yet.', style: AppTextStyles.caption)
        else
          _grid(options.amenities),
        if (options != null && options.rooms.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          Text('Other rooms', style: AppTextStyles.bodyBold),
          _grid(options.rooms),
        ],
        const SizedBox(height: AppSpacing.s12),
      ],
    );
  }
}
