import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../services/cart_watch_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/info_card.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';

/// Open customer requirements ("I have a property") and carts customers sent to this agent.
class AgentRequirementsScreen extends StatefulWidget {
  const AgentRequirementsScreen({super.key});

  @override
  State<AgentRequirementsScreen> createState() => _AgentRequirementsScreenState();
}

class _AgentRequirementsScreenState extends State<AgentRequirementsScreen> {
  late final CartWatchService _service;
  List<Map<String, dynamic>> _reqs = [];
  List<Map<String, dynamic>> _carts = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _service = CartWatchService(ApiClient.instance.dio);
    _load();
  }

  void _toast(String m) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  String _err(Object e) => e is ApiException ? errorMessageFor(e) : 'Something went wrong.';

  Future<void> _load() async {
    try {
      final reqs = await _service.getOpenRequirements();
      final carts = await _service.getReceivedCarts();
      if (!mounted) return;
      setState(() {
        _reqs = reqs;
        _carts = carts;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _toast(_err(e));
    }
  }

  Future<void> _have(String id) async {
    try {
      await _service.haveProperty(id);
      _toast('Customer notified with your details');
      await _load();
    } catch (e) {
      _toast(_err(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: BackAppBar(
          title: const Text('Requirements'),
          bottom: const TabBar(tabs: [Tab(text: 'Open requirements'), Tab(text: 'Carts received')]),
        ),
        body: _loading
            ? const BrandLoader()
            : TabBarView(children: [_reqTab(), _cartTab()]),
      ),
    );
  }

  Widget _reqTab() {
    if (_reqs.isEmpty) {
      return const EmptyState(message: 'No open customer requirements right now.', icon: Icons.radar_outlined);
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.builder(
        padding: const EdgeInsets.all(AppSpacing.screenH),
        itemCount: _reqs.length,
        itemBuilder: (_, i) {
          final r = _reqs[i];
          return InfoCard(
            icon: Icons.home_work_outlined,
            title: '${r['purpose']} · ${r['bhk'] != null ? '${r['bhk']} BHK' : 'Any size'}',
            facts: [
              (Icons.location_on_outlined, '${r['societyName'] ?? 'Any society'} · within ${r['radiusKm']} km'),
              if (r['budgetMax'] != null) (Icons.payments_outlined, 'Up to ₹${r['budgetMax']}'),
            ],
            actions: [AppButton(label: 'I have a property', onPressed: () => _have(r['id'] as String))],
          );
        },
      ),
    );
  }

  Widget _cartTab() {
    if (_carts.isEmpty) {
      return const EmptyState(message: 'No customer has sent you a cart yet.', icon: Icons.shopping_cart_outlined);
    }
    return ListView.builder(
      padding: const EdgeInsets.all(AppSpacing.screenH),
      itemCount: _carts.length,
      itemBuilder: (_, i) {
        final c = _carts[i];
        final items = (c['items'] as List).cast<Map<String, dynamic>>();
        return Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.s12),
          child: AppCard(
            padding: EdgeInsets.zero,
            child: ExpansionTile(
              title: Text('${items.length} properties'),
              subtitle: Text('${c['createdAt']}'.split('T').first),
              shape: const Border(),
              children: [
                for (final it in items) ListTile(title: Text('${it['title']}'), subtitle: Text('${it['city'] ?? ''} · ₹${it['price']}')),
              ],
            ),
          ),
        );
      },
    );
  }
}
