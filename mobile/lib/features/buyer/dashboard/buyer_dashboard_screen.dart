import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../../../core/widgets/brand_logo.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../../core/widgets/my_plan_cards.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/validators.dart';
import '../../../core/utils/media.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/brand_page.dart';
import '../../../core/widgets/menu_section.dart';
import '../../../core/widgets/empty_state.dart';
import '../../../core/widgets/error_view.dart';
import '../../../core/widgets/change_partner_dialog.dart';
import '../../../core/widgets/journey.dart';
import '../../../core/widgets/property_code.dart';
import '../../../models/buyer_appointment.dart';
import '../../../models/buyer_profile.dart';
import '../../../models/property.dart';
import '../../../providers/customer_auth_provider.dart';
import '../../../services/buyer_service.dart';
import '../../../services/public_listings_service.dart';
import '../../../core/utils/input_formats.dart';
import '../../../core/theme/app_text_styles.dart';

const _switchReasons = ['Unresponsive', 'No-show', 'Unprofessional', 'Other'];

class BuyerDashboardScreen extends StatefulWidget {
  const BuyerDashboardScreen({super.key});

  @override
  State<BuyerDashboardScreen> createState() => _BuyerDashboardScreenState();
}

class _BuyerDashboardScreenState extends State<BuyerDashboardScreen> {
  late final BuyerService _service;
  BuyerMe? _me;
  List<BuyerAppointment> _appointments = [];
  bool _loading = true;
  String? _loadError;
  bool _changing = false;

  @override
  void initState() {
    super.initState();
    _service = BuyerService(ApiClient.instance.dio);
    _load();
  }

  // Keeps whatever's already on screen while a reload is in flight — the
  // old FutureBuilder-per-call approach blanked the whole dashboard to a
  // spinner after every save/unsave/no-show tap, which read as broken.
  Future<void> _load() async {
    if (_me == null) setState(() { _loading = true; });
    try {
      final meFuture = _service.getMe();
      final appointmentsFuture = _service.getAppointments();
      final me = await meFuture;
      final appointments = await appointmentsFuture;
      if (!mounted) return;
      setState(() {
        _me = me;
        _appointments = appointments;
        _loading = false;
        _loadError = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() { _loading = false; });
      if (_me == null) {
        setState(() { _loadError = errorMessageFor(e); });
      } else {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
      }
    }
  }

  Future<void> _logout() async {
    await context.read<CustomerAuthProvider>().logout();
    if (!mounted) return;
    context.go(RoutePaths.home);
  }

  Future<void> _saveProfile(String name, String? email, String? phone) async {
    if (phone != null && Validators.phone(phone) != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid 10-digit mobile number (starting with 6, 7, 8 or 9).')),
      );
      return;
    }
    try {
      await _service.updateProfile(name: name, email: email, phone: phone);
      if (!mounted) return;
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Profile saved.')));
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  Future<void> _toggleSaved(String propertyId) async {
    try {
      await _service.toggleSavedProperty(propertyId);
      if (!mounted) return;
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  Future<void> _ringProperty(String propertyId) async {
    try {
      final remaining = await _service.ringProperty(propertyId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            remaining > 0
                ? 'Ring sent to the channel partner — $remaining left today.'
                : "Ring sent to the channel partner — that's both rings used for today.",
          ),
        ),
      );
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  Future<void> _markNoShow(String appointmentId) async {
    try {
      await _service.markNoShow(appointmentId);
      if (!mounted) return;
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Reported — new channel partners are being notified.')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  Future<void> _changePartner() async {
    final reason = await askChangePartnerReason(context, only: kBuyerChangeReasons);
    if (reason == null || !mounted) return;
    setState(() { _changing = true; });
    String message;
    try {
      await PublicListingsService(ApiClient.instance.dio).changePartner(reason);
      message = 'Done. Open a property and press the Buzzer to get a new channel partner.';
    } on ApiException catch (e) {
      message = e.code.contains(' ') ? e.code : errorMessageFor(e);
    }
    if (!mounted) return;
    setState(() { _changing = false; });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    await _load();
  }

  Future<void> _openSwitchAgent(CurrentAgent agent) async {
    final result = await showAppBottomSheet<({String reason, bool isComplaint})>(
      context: context,
      title: 'Switch channel partner',
      builder: (context) => _SwitchAgentSheet(agent: agent),
    );
    if (result == null || !mounted) return;

    try {
      await _service.switchAgent(
        fromAgentId: agent.id,
        reason: result.reason,
        isComplaint: result.isComplaint,
        latitude: agent.latitude,
        longitude: agent.longitude,
      );
      if (!mounted) return;
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Switch request submitted.')));
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(errorMessageFor(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = _me;
    final name = me?.user.name ?? context.watch<CustomerAuthProvider>().name;
    return BrandPage(
      onRefresh: _load,
      actions: [
        IconButton(icon: const Icon(Icons.shopping_cart_outlined), tooltip: 'My cart', onPressed: () => context.push(RoutePaths.buyerCart)),
        IconButton(icon: const Icon(Icons.logout), tooltip: 'Log out', onPressed: _logout),
      ],
      header: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            name == null || name.trim().isEmpty ? 'Your home search' : 'Hello, ${name.trim().split(RegExp(r'\s+')).first}',
            style: AppTextStyles.h1.copyWith(color: AppColors.onNight),
          ),
          if (me != null) ...[
            const SizedBox(height: AppSpacing.md),
            NightStats([
              (Icons.event_available_outlined, '${_appointments.length}', 'Visits'),
              (Icons.home_work_outlined, '${me.properties.length}', 'Homes'),
              (Icons.favorite_border, '${me.savedProperties.length}', 'Saved'),
            ]),
          ],
        ],
      ),
      children: me == null
          ? [_loading ? const BrandLoader() : ErrorView(message: _loadError ?? 'Something went wrong.', onRetry: _load)]
          : _sections(me),
    );
  }

  List<Widget> _sections(BuyerMe me) => [
        if (me.hasJourney) ...[
          const _SectionLabel('Your channel partner'),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                JourneyPartnerBox(me.partner, call: true),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  me.partner != null
                      ? 'Tell them which property you like. They will arrange the visit for every property.'
                      : me.waitingFor != null
                          ? 'Your buzzer for "${me.waitingFor}" is still open. The partner who accepts it will help you with every property.'
                          : 'Open a property and press the Buzzer. The partner who accepts will help you with every property.',
                  style: AppTextStyles.caption,
                ),
                if (me.partner != null) ...[
                  const SizedBox(height: AppSpacing.sm),
                  AppButton(label: 'Change channel partner', variant: AppButtonVariant.secondary, expand: true, loading: _changing, onPressed: _changing ? null : _changePartner),
                ],
              ],
            ),
          ),
          _SectionLabel('Homes you asked about (${me.properties.length})'),
          if (me.properties.isEmpty)
            const EmptyState(message: 'Homes you open or ring the Buzzer for appear here.', icon: Icons.home_work_outlined)
          else
            for (final p in me.properties) Padding(padding: const EdgeInsets.only(bottom: AppSpacing.s12), child: _PropertyCard(p)),
        ],
        const MenuSection(title: 'Quick actions', items: [
          (Icons.notifications_active_outlined, 'Post my requirement', RoutePaths.buyerDispatch),
          (Icons.travel_explore_outlined, 'My requirements', RoutePaths.buyerMyRequirements),
          (Icons.payments_outlined, 'My payments', RoutePaths.buyerPayments),
          (Icons.home_work_outlined, 'My property', RoutePaths.ownerStatus),
        ]),
        const MyPlanCards(),
        if (me.currentAgent != null) ...[
          const _SectionLabel('Partner for the need you posted'),
          _CurrentAgentCard(agent: me.currentAgent!, switchGate: me.switchGate, onSwitch: () => _openSwitchAgent(me.currentAgent!)),
        ],
        const _SectionLabel('Scheduled visits'),
        if (_appointments.isEmpty)
          const EmptyState(message: 'No visits yet. Unlock a home and set a meeting with its partner.', icon: Icons.event_available_outlined)
        else
          for (final a in _appointments)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: _AppointmentCard(appointment: a, onNoShow: () => _markNoShow(a.id)),
            ),
        _SectionLabel('Saved properties (${me.savedProperties.length})'),
        if (me.savedProperties.isEmpty)
          const EmptyState(message: 'Homes you save appear here.', icon: Icons.favorite_border)
        else
          GridView.builder(
            shrinkWrap: true,
            padding: EdgeInsets.zero,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: me.savedProperties.length,
            gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: AppSpacing.s12,
              crossAxisSpacing: AppSpacing.s12,
              mainAxisExtent: (MediaQuery.sizeOf(context).width / 2 - 22) * 0.75 + 34 + 92 * MediaQuery.textScalerOf(context).scale(1),
            ),
            itemBuilder: (context, i) {
              final property = me.savedProperties[i];
              return _SavedPropertyCard(
                property: property,
                onUnsave: () => _toggleSaved(property.id),
                onRing: () => _ringProperty(property.id),
              );
            },
          ),
        _SectionLabel('My enquiries (${me.enquiries.length})'),
        if (me.enquiries.isEmpty)
          const EmptyState(message: 'Questions you send about a home appear here.', icon: Icons.forum_outlined)
        else
          ...me.enquiries.map((e) => Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      e.propertyTitle ?? 'General enquiry',
                      style: AppTextStyles.bodyBold,
                    ),
                    if ((e.message ?? '').isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.xs),
                      Text(e.message!, style: Theme.of(context).textTheme.bodySmall),
                    ],
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      Formatters.date(e.createdAt),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ))),
        const _SectionLabel('My details'),
        _ProfileCard(user: me.user, onSave: _saveProfile),
      ];
}

/// One home this buyer asked about: what it is, the partner on it and the steps so far.
class _PropertyCard extends StatelessWidget {
  const _PropertyCard(this.p);
  final BuyerProperty p;

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                JourneyPhoto(p.image),
                const SizedBox(width: AppSpacing.s12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.title, style: AppTextStyles.h3),
                      Text(p.statusLabel, style: AppTextStyles.bodyBold.copyWith(color: AppColors.primaryDark)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            if (p.code case final code?) ...[PropertyCode(code), const SizedBox(height: AppSpacing.sm)],
            JourneyDetails(p.details),
            const SizedBox(height: AppSpacing.s12),
            JourneyPartnerBox(p.partner, call: true),
            const SizedBox(height: AppSpacing.sm),
            JourneySteps(p.steps),
            if (p.slug case final slug?) ...[
              const SizedBox(height: AppSpacing.sm),
              AppButton(label: 'Open property', variant: AppButtonVariant.secondary, expand: true, onPressed: () => context.push(RoutePaths.listingDetailPath(slug))),
            ],
          ],
        ),
      );
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: AppSpacing.s20, bottom: AppSpacing.sm),
        child: Text(text, style: AppTextStyles.h2),
      );
}

class _ProfileCard extends StatefulWidget {
  const _ProfileCard({required this.user, required this.onSave});

  final BuyerUser user;
  final Future<void> Function(String name, String? email, String? phone) onSave;

  @override
  State<_ProfileCard> createState() => _ProfileCardState();
}

class _ProfileCardState extends State<_ProfileCard> {
  late final _nameController = TextEditingController(text: widget.user.name);
  late final _emailController = TextEditingController(text: widget.user.email ?? '');
  late final _phoneController = TextEditingController(text: widget.user.phone ?? '');
  bool _saving = false;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() { _saving = true; });
    await widget.onSave(
      _nameController.text.trim(),
      _emailController.text.trim().isEmpty ? null : _emailController.text.trim(),
      _phoneController.text.trim().isEmpty ? null : _phoneController.text.trim(),
    );
    if (mounted) setState(() { _saving = false; });
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextFormField(
            controller: _nameController,
            decoration: const InputDecoration(
              labelText: 'Name',
              prefixIcon: Icon(Icons.person_outline),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          TextFormField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            inputFormatters: phoneFormatters,
            validator: (v) => (v == null || v.trim().isEmpty) ? null : Validators.phone(v),
            decoration: const InputDecoration(
              labelText: 'Phone',
              prefixIcon: Icon(Icons.call_outlined),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          TextFormField(
            controller: _emailController,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(
              labelText: 'Email',
              prefixIcon: Icon(Icons.mail_outline),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(label: 'Save profile', loading: _saving, onPressed: _save),
        ],
      ),
    );
  }
}

class _CurrentAgentCard extends StatelessWidget {
  const _CurrentAgentCard({required this.agent, required this.switchGate, required this.onSwitch});

  final CurrentAgent agent;
  final SwitchGate? switchGate;
  final VoidCallback onSwitch;

  @override
  Widget build(BuildContext context) {
    final blocked = switchGate != null && !switchGate!.allowed;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(AppRadius.sm),
                ),
                child: const Icon(Icons.badge_outlined, color: AppColors.primary, size: 20),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  [agent.name, agent.agentCode, agent.shopName, agent.phone].where((s) => s != null).join(' · '),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          if (blocked)
            Text(
              switchGate!.reason == 'dailyLimitReached'
                  ? 'You\'ve used all 3 switches allowed today.'
                  : switchGate!.nextAllowedAt != null
                      ? 'You can switch again after ${switchGate!.nextAllowedAt!.toLocal().hour}:${switchGate!.nextAllowedAt!.toLocal().minute.toString().padLeft(2, '0')}.'
                      : 'You can\'t switch right now.',
              style: Theme.of(context).textTheme.bodySmall,
            )
          else
            AppButton(
              label: 'Switch channel partner',
              variant: AppButtonVariant.secondary,
              onPressed: onSwitch,
            ),
        ],
      ),
    );
  }
}

class _SwitchAgentSheet extends StatefulWidget {
  const _SwitchAgentSheet({required this.agent});
  final CurrentAgent agent;

  @override
  State<_SwitchAgentSheet> createState() => _SwitchAgentSheetState();
}

class _SwitchAgentSheetState extends State<_SwitchAgentSheet> {
  String? _reason;
  bool _isComplaint = false;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            DropdownButtonFormField<String>(
              initialValue: _reason,
              decoration: const InputDecoration(labelText: 'Reason (required)'),
              items: _switchReasons
                  .map((r) => DropdownMenuItem(value: r, child: Text(r)))
                  .toList(),
              onChanged: (v) => setState(() { _reason = v; }),
            ),
            const SizedBox(height: AppSpacing.sm),
            CheckboxListTile(
              value: _isComplaint,
              onChanged: (v) => setState(() { _isComplaint = v ?? false; }),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
              title: Text(
                'File this as a formal complaint',
                style: AppTextStyles.caption,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              label: 'Confirm switch',
              expand: true,
              onPressed: _reason == null
                  ? null
                  : () => Navigator.of(context)
                      .pop((reason: _reason!, isComplaint: _isComplaint)),
            ),
          ],
        ),
      ),
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.appointment, required this.onNoShow});

  final BuyerAppointment appointment;
  final VoidCallback onNoShow;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        boxShadow: AppColors.cardShadow,
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  appointment.propertyTitle ?? [appointment.agentCode, appointment.masterId].where((s) => s != null).join(' · '),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                if (appointment.partnerName != null)
                  Text(
                    'With ${[appointment.partnerName, appointment.agentCode, appointment.partnerPhone].where((s) => s != null).join(' · ')}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                Text(
                  Formatters.dateTime(appointment.scheduledAt),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                Text(const {'SCHEDULED': 'Visit fixed', 'COMPLETED': 'Visited', 'NO_SHOW': 'Partner did not come', 'CANCELLED': 'Cancelled'}[appointment.status] ?? appointment.status, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
          ),
          if (appointment.status == 'SCHEDULED' && appointment.isDue)
            TextButton(
              onPressed: onNoShow,
              child: const Text('Channel Partner didn\'t show'),
            ),
        ],
      ),
    );
  }
}

class _SavedPropertyCard extends StatelessWidget {
  const _SavedPropertyCard({required this.property, required this.onUnsave, required this.onRing});

  final Property property;
  final VoidCallback onUnsave;
  final VoidCallback onRing;

  @override
  Widget build(BuildContext context) {
    final isRent = property.listingType == 'RENT';
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppRadius.md),
        boxShadow: AppColors.cardShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Stack(
            children: [
              AspectRatio(
                aspectRatio: 4 / 3,
                child: property.coverImageUrl.isNotEmpty
                    ? CachedNetworkImage(
                        imageUrl: resolveMediaUrl(property.coverImageUrl),
                        fit: BoxFit.cover,
                        placeholder: (context, url) => Container(color: AppColors.primaryLight),
                        errorWidget: (context, url, error) =>
                            Container(color: AppColors.primaryLight),
                      )
                    : Container(
                        color: AppColors.primaryLight,
                        child: const Icon(Icons.home_outlined, color: AppColors.textSecondary),
                      ),
              ),
              Positioned(
                top: 6,
                right: 6,
                child: GestureDetector(
                  onTap: onUnsave,
                  child: Container(
                    width: 28,
                    height: 28,
                    decoration: BoxDecoration(
                      color: AppColors.textPrimary.withValues(alpha: 0.55),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.favorite, size: 16, color: AppColors.primaryLight),
                  ),
                ),
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  Formatters.price(property.price, perMonth: isRent),
                  style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primary),
                ),
                const SizedBox(height: 2),
                Text(
                  property.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600),
                ),
                Text(
                  property.locationLabel,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                if (property.canRing) ...[
                  const SizedBox(height: AppSpacing.sm),
                  _RingButton(
                    remaining: property.ringsRemainingToday,
                    onRing: onRing,
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// Manual ring to the channel partner who listed this saved property — capped
// at 2/day server-side (src/lib/propertyRing.ts); the button disables itself
// once this property's quota for today is used.
class _RingButton extends StatelessWidget {
  const _RingButton({required this.remaining, required this.onRing});

  final int remaining;
  final VoidCallback onRing;

  @override
  Widget build(BuildContext context) {
    final canRing = remaining > 0;
    return InkWell(
      onTap: canRing ? onRing : null,
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 5),
        decoration: BoxDecoration(
          color: canRing ? AppColors.primary.withValues(alpha: 0.12) : AppColors.primaryLight,
          borderRadius: BorderRadius.circular(AppRadius.sm),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.notifications_active_outlined,
              size: 16,
              color: canRing ? AppColors.primary : AppColors.textSecondary,
            ),
            const SizedBox(width: AppSpacing.xs),
            Text(
              canRing ? 'Ring partner ($remaining left)' : 'Ring used for today',
              style: AppTextStyles.small.copyWith(fontWeight: FontWeight.w600, color: canRing ? AppColors.primary : AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}
