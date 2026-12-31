import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../network/api_client.dart';
import '../theme/app_colors.dart';
import '../theme/app_text_styles.dart';
import 'app_bottom_sheet.dart';

/// The full address of a page on the site (the server sends the path of its payment page).
String siteLink(String path) => '${ApiClient.baseUrl}$path';

/// Copies a link to send in any other app.
Future<void> copyLink(BuildContext context, String text) async {
  await Clipboard.setData(ClipboardData(text: text));
  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied. Paste it anywhere to share.')));
}

/// Opens WhatsApp with [text] ready to send; copies it when WhatsApp cannot be opened.
Future<void> shareOnWhatsApp(BuildContext context, String text) async {
  final uri = Uri.parse('https://wa.me/?text=${Uri.encodeComponent(text)}');
  if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && context.mounted) {
    await Clipboard.setData(ClipboardData(text: text));
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not open WhatsApp. The link is copied.')));
  }
}

/// "Share payment link": send the link on WhatsApp or copy it, so someone else can pay for it too.
Future<void> showShareLinkSheet(BuildContext context, {required String message, required String path}) {
  final link = siteLink(path);
  final text = '$message $link';
  return showAppBottomSheet<void>(
    context: context,
    title: 'Share payment link',
    useRootNavigator: true,
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewPaddingOf(ctx).bottom + 8),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Text(link, style: AppTextStyles.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
          ),
          ListTile(
            leading: const Icon(Icons.send_outlined, color: AppColors.primaryDark),
            title: const Text('Share on WhatsApp'),
            onTap: () {
              Navigator.of(ctx).pop();
              shareOnWhatsApp(context, text);
            },
          ),
          ListTile(
            leading: const Icon(Icons.link_rounded, color: AppColors.primaryDark),
            title: const Text('Copy link'),
            onTap: () {
              Navigator.of(ctx).pop();
              copyLink(context, text);
            },
          ),
        ],
      ),
    ),
  );
}
