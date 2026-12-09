import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';

/// Which room a photo shows (same values as the server's PropertyImageCategory).
const kPhotoTags = <String, String>{
  'EXTERIOR': 'Exterior',
  'LIVING_ROOM': 'Living Room',
  'BEDROOM': 'Bedroom',
  'KITCHEN': 'Kitchen',
  'BATHROOM': 'Bathroom',
  'DINING': 'Dining',
  'BALCONY': 'Balcony',
  'FLOOR_PLAN': 'Floor Plan',
  'OTHER': 'Other',
};

/// One chosen photo with a remove button and, under it, the room it shows.
class PhotoTagTile extends StatelessWidget {
  const PhotoTagTile({super.key, required this.image, required this.tag, required this.onTag, required this.onRemove, this.askRoom = true});

  final ImageProvider image;
  final String? tag;
  final ValueChanged<String> onTag;
  final VoidCallback onRemove;

  /// Rooms only make sense for a home (BHK); a plot, shop or warehouse photo gets no "which room?" choice.
  final bool askRoom;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 108,
      child: Column(
        children: [
          Stack(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.sm),
                child: Image(image: image, width: 108, height: 84, fit: BoxFit.cover),
              ),
              Positioned(
                right: 2,
                top: 2,
                child: InkWell(
                  onTap: onRemove,
                  child: const CircleAvatar(radius: 11, backgroundColor: AppColors.textSecondary, child: Icon(Icons.close, size: 16, color: AppColors.surface)),
                ),
              ),
            ],
          ),
          if (askRoom)
          DropdownButton<String>(
            value: tag,
            isExpanded: true,
            isDense: true,
            hint: Text('Which room?', style: AppTextStyles.caption),
            style: AppTextStyles.caption.copyWith(color: AppColors.textPrimary),
            items: [for (final t in kPhotoTags.entries) DropdownMenuItem(value: t.key, child: Text(t.value))],
            onChanged: (t) {
              if (t != null) onTag(t);
            },
          ),
        ],
      ),
    );
  }
}
