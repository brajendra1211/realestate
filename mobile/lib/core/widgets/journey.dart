import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_text_styles.dart';
import '../utils/formatters.dart';
import '../utils/media.dart';

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

/// The channel partner assigned to a property or a buyer.
class JourneyPartner {
  JourneyPartner({required this.name, this.code, this.shopName, this.phone, this.since});

  factory JourneyPartner.fromJson(Map<String, dynamic> j) => JourneyPartner(
        name: j['name'] as String,
        code: j['code'] as String?,
        shopName: j['shopName'] as String?,
        phone: j['phone'] as String?,
        since: _date(j['since']),
      );

  final String name;
  final String? code;
  final String? shopName;
  final String? phone;
  final DateTime? since;
}

/// One step of a property's way; [text] is set on the step it is waiting on.
class JourneyStep {
  JourneyStep(Map<String, dynamic> j)
      : label = j['label'] as String,
        done = j['done'] == true,
        at = _date(j['at']),
        text = j['text'] as String?;

  final String label;
  final bool done;
  final DateTime? at;
  final String? text;

  static List<JourneyStep> list(Object? json) => [for (final s in (json as List?) ?? const []) JourneyStep(s as Map<String, dynamic>)];
}

/// Label and value pairs, as worded by the server.
List<(String, String)> journeyDetails(Object? json) => [for (final r in (json as List?) ?? const []) ('${(r as List)[0]}', '${r[1]}')];

class JourneyPhoto extends StatelessWidget {
  const JourneyPhoto(this.url, {super.key});
  final String? url;

  @override
  Widget build(BuildContext context) {
    const none = ColoredBox(color: AppColors.primaryLight, child: Center(child: Icon(Icons.home_outlined, color: AppColors.primary)));
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: SizedBox(
        width: 72,
        height: 72,
        child: (url ?? '').isEmpty ? none : CachedNetworkImage(imageUrl: resolveMediaUrl(url!), fit: BoxFit.cover, placeholder: (_, _) => none, errorWidget: (_, _, _) => none),
      ),
    );
  }
}

class JourneyDetails extends StatelessWidget {
  const JourneyDetails(this.rows, {super.key});
  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          for (final (label, value) in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(flex: 2, child: Text(label, style: AppTextStyles.caption)),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(flex: 3, child: Text(value, style: AppTextStyles.bodyBold)),
                ],
              ),
            ),
        ],
      );
}

/// Who is assigned, or that nobody is yet. [call] adds the number to ring.
class JourneyPartnerBox extends StatelessWidget {
  const JourneyPartnerBox(this.partner, {super.key, this.none = 'Not assigned yet.', this.call = false});
  final JourneyPartner? partner;
  final String none;
  final bool call;

  @override
  Widget build(BuildContext context) {
    final p = partner;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.s12),
      decoration: BoxDecoration(
        color: p == null ? AppColors.background : AppColors.success.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(AppRadius.sm),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Channel partner', style: AppTextStyles.small),
          Text(p == null ? none : '${p.name}${p.code == null ? '' : ' (${p.code})'}', style: AppTextStyles.bodyBold),
          if (p?.shopName case final shop?) Text(shop, style: AppTextStyles.caption),
          if (p?.since case final since?) Text('Assigned on ${Formatters.dateTime(since)}', style: AppTextStyles.small),
          if (call && p?.phone != null)
            TextButton.icon(
              style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 44), foregroundColor: AppColors.successDark),
              icon: const Icon(Icons.call_outlined, size: 18),
              label: Text('Call ${p!.phone}'),
              onPressed: () => launchUrl(Uri(scheme: 'tel', path: p.phone)),
            ),
        ],
      ),
    );
  }
}

class JourneySteps extends StatelessWidget {
  const JourneySteps(this.steps, {super.key});
  final List<JourneyStep> steps;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          for (final s in steps)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (s.done)
                    const Icon(Icons.check_circle, size: 20, color: AppColors.success, semanticLabel: 'Done')
                  else if (s.text != null)
                    const Icon(Icons.hourglass_top, size: 20, color: AppColors.warningDark, semanticLabel: 'Now')
                  else
                    const Icon(Icons.radio_button_unchecked, size: 20, color: AppColors.textMuted, semanticLabel: 'Later'),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(s.label, style: s.done || s.text != null ? AppTextStyles.bodyBold : AppTextStyles.body),
                        if (s.at case final at?) Text(Formatters.dateTime(at), style: AppTextStyles.small),
                        if (s.text case final text?) Text(text, style: AppTextStyles.caption),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      );
}
