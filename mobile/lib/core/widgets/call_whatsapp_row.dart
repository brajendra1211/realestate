import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/app_spacing.dart';
import 'app_button.dart';

/// "Call" and "WhatsApp" side by side for one number; WhatsApp opens with [text] ready to send.
class CallWhatsAppRow extends StatelessWidget {
  const CallWhatsAppRow({super.key, required this.phone, required this.text});

  final String phone;
  final String text;

  @override
  Widget build(BuildContext context) {
    final digits = phone.replaceAll(RegExp(r'\D'), '');
    return Row(
      children: [
        Expanded(child: AppButton(label: 'Call', icon: Icons.call, expand: true, onPressed: () => launchUrl(Uri(scheme: 'tel', path: phone)))),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: AppButton(
            label: 'WhatsApp',
            icon: Icons.chat,
            expand: true,
            variant: AppButtonVariant.secondary,
            onPressed: () => launchUrl(
              Uri.parse('https://wa.me/${digits.length == 10 ? '91$digits' : digits}?text=${Uri.encodeComponent(text)}'),
              mode: LaunchMode.externalApplication,
            ),
          ),
        ),
      ],
    );
  }
}
