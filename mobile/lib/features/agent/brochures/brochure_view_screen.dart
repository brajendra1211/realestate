import 'dart:ui' as ui;

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';

import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/widgets/share_link_sheet.dart';
import '../../../services/agent_work_service.dart';
import 'brochure_poster.dart';

/// One brochure, drawn in the app: look at it, save it as a picture, or send its link on WhatsApp.
class BrochureViewScreen extends StatefulWidget {
  const BrochureViewScreen({super.key, required this.brochure, required this.poster, this.reused = false});
  final Brochure brochure;
  final BrochurePosterData poster;

  /// The partner already had this same brochure, so no credit was used.
  final bool reused;

  @override
  State<BrochureViewScreen> createState() => _BrochureViewScreenState();
}

class _BrochureViewScreenState extends State<BrochureViewScreen> {
  final _posterKey = GlobalKey();
  Future<bool>? _ready;
  bool _saving = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _ready ??= _load();
  }

  /// Photos and fonts first, so a half-loaded poster is never shown or saved. False when a photo did not load.
  Future<bool> _load() async {
    var ok = true;
    final fonts = posterFonts();
    await Future.wait([
      for (final photo in posterPhotos(widget.poster)) precacheImage(photo, context, onError: (_, _) => ok = false),
    ]).timeout(const Duration(seconds: 30), onTimeout: () {
      ok = false;
      return const [];
    });
    await fonts;
    return ok;
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final poster = _posterKey.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await poster.toImage(pixelRatio: 2);
      final png = await image.toByteData(format: ui.ImageByteFormat.png);
      image.dispose();
      final path = await FilePicker.platform.saveFile(fileName: 'brochure-${widget.brochure.id}.png', type: FileType.image, bytes: png!.buffer.asUint8List());
      if (path != null && mounted) _say('Brochure saved. You can send it from your files or gallery.');
    } catch (_) {
      if (mounted) _say('Could not save the brochure. Please try again, or send its link on WhatsApp.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: BackAppBar(title: const Text('Your brochure')),
      body: SafeArea(
        child: FutureBuilder<bool>(
          future: _ready,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) return const BrandLoader();
            if (snap.data != true) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('The photos could not be loaded. Your brochure is safe, and opening it again is free.', textAlign: TextAlign.center),
                      const SizedBox(height: AppSpacing.md),
                      AppButton(label: 'Try again', icon: Icons.refresh_rounded, onPressed: () => setState(() { _ready = _load(); })),
                    ],
                  ),
                ),
              );
            }
            return Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                children: [
                  if (widget.reused)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                      child: Text('You already had this brochure, so no credit was used.', textAlign: TextAlign.center, style: t.bodySmall),
                    ),
                  Expanded(
                    child: InteractiveViewer(
                      maxScale: 5,
                      child: Center(
                        child: FittedBox(child: RepaintBoundary(key: _posterKey, child: BrochurePoster(widget.poster))),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  AppButton(label: 'Save to phone', icon: Icons.folder_outlined, expand: true, loading: _saving, onPressed: _saving ? null : _save),
                  const SizedBox(height: AppSpacing.sm),
                  AppButton(
                    label: 'Send link on WhatsApp',
                    icon: Icons.send_outlined,
                    expand: true,
                    variant: AppButtonVariant.secondary,
                    onPressed: () => shareOnWhatsApp(context, '${widget.brochure.title}\n${widget.brochure.url}'),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
