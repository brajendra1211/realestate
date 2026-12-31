import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';
import '../../../core/payments/razorpay_checkout.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../services/agent_work_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/utils/formatters.dart';
import 'brochure_view_screen.dart';

/// Brochure maker: one credit per brochure, 10 credits for Rs 100 (Razorpay).
class AgentBrochuresScreen extends StatefulWidget {
  const AgentBrochuresScreen({super.key});

  @override
  State<AgentBrochuresScreen> createState() => _AgentBrochuresScreenState();
}

class _AgentBrochuresScreenState extends State<AgentBrochuresScreen> {
  late final AgentWorkService _service = AgentWorkService(ApiClient.instance.dio);
  late Future<BrochuresData> _future = _service.brochures();
  final _property = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _property.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() { _future = _service.brochures(); });
    await _future;
  }

  Future<void> _create() async {
    if (_property.text.trim().isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final made = await _service.createBrochure(_property.text.trim());
      if (!mounted) return;
      _property.clear();
      _open(made.brochure, reused: made.reused);
    } catch (e) {
      if (mounted) setState(() { _error = workError(e); });
    } finally {
      // Also after an error: the brochure may have been made although the answer got lost on the way.
      if (mounted) setState(() { _busy = false; _future = _service.brochures(); });
    }
  }

  void _open(Brochure b, {bool reused = false}) {
    final poster = b.poster;
    if (poster == null) {
      launchUrl(Uri.parse(b.url), mode: LaunchMode.externalApplication);
      return;
    }
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => BrochureViewScreen(brochure: b, poster: poster, reused: reused)));
  }

  Future<void> _recharge() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final o = await _service.brochureRechargeOrder();
      final paid = await openRazorpayCheckout(keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, description: 'Brochure credits');
      if (paid != null) {
        await _service.brochureRechargeVerify(paid.orderId, paid.paymentId, paid.signature);
        await _reload();
      }
    } catch (e) {
      setState(() { _error = workError(e); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: BackAppBar(title: const Text('Brochure maker')),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: FutureBuilder<BrochuresData>(
          future: _future,
          builder: (context, snap) {
            // A reload keeps the list (and what is typed) on screen.
            if (snap.connectionState != ConnectionState.done && !snap.hasData) return const BrandLoader();
            if (snap.hasError) {
              return ListView(children: [Padding(padding: const EdgeInsets.all(AppSpacing.lg), child: Text(workError(snap.error!), textAlign: TextAlign.center))]);
            }
            final d = snap.data!;
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.md),
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(AppSpacing.md),
                  decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(AppRadius.md), boxShadow: AppColors.cardShadow),
                  // The button goes below when the phone's text is large.
                  child: Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: AppSpacing.md,
                    runSpacing: AppSpacing.sm,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${d.credits} credits', style: t.displayLarge),
                          Text('₹${d.packPrice} for ${d.packCredits} credits. 1 credit = 1 brochure, or 1 partner property opened.', style: t.bodySmall),
                        ],
                      ),
                      AppButton(label: 'Recharge ₹${d.packPrice}', icon: Icons.bolt, loading: _busy, onPressed: _busy ? null : _recharge),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                if (_error != null)
                  Padding(padding: const EdgeInsets.only(bottom: AppSpacing.sm), child: Text(_error!, style: const TextStyle(color: AppColors.error, fontWeight: FontWeight.w600))),
                TextField(
                  controller: _property,
                  decoration: const InputDecoration(labelText: 'Property code or link', hintText: 'PROP-NOI-2026-1001'),
                ),
                const SizedBox(height: AppSpacing.sm),
                AppButton(label: 'Make brochure (1 credit)', icon: Icons.picture_as_pdf_outlined, expand: true, loading: _busy, onPressed: _busy ? null : _create),
                const SizedBox(height: AppSpacing.xs),
                Text('A credit is used only when a new brochure is made. Opening it again is free.', style: t.bodySmall),
                const SizedBox(height: AppSpacing.lg),
                Text('Your brochures', style: t.titleMedium),
                const SizedBox(height: AppSpacing.sm),
                if (d.brochures.isEmpty)
                  const EmptyState(icon: Icons.description_outlined, message: 'No brochures yet.')
                else
                  for (final b in d.brochures)
                    InfoCard(
                      icon: Icons.description_outlined,
                      title: b.title,
                      facts: [(Icons.event_outlined, b.createdAt.isEmpty ? null : Formatters.date(DateTime.parse(b.createdAt)))],
                      actions: [
                        AppButton(
                          label: 'Open',
                          icon: Icons.visibility_outlined,
                          variant: AppButtonVariant.secondary,
                          onPressed: () => _open(b),
                        ),
                        AppButton(
                          label: 'Copy link',
                          icon: Icons.copy,
                          variant: AppButtonVariant.secondary,
                          onPressed: () {
                            Clipboard.setData(ClipboardData(text: b.url));
                            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
                          },
                        ),
                      ],
                    ),
              ],
            );
          },
        ),
      ),
    );
  }
}
