import '../../../core/payments/razorpay_checkout.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:provider/provider.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/router/route_paths.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/error_messages.dart';
import '../../../core/widgets/app_button.dart';
import '../../../providers/customer_auth_provider.dart';
import '../../../services/agent_shop_service.dart';
import '../../../core/widgets/back_app_bar.dart';
import '../../../core/widgets/brand_logo.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/theme/app_spacing.dart';

class AgentQrScannerScreen extends StatefulWidget {
  const AgentQrScannerScreen({super.key, this.code, this.choice});

  /// A partner code already scanned (Buy or Rent chosen, the shop's Pay button, or back from login): goes straight to paying.
  final String? code;

  /// 'buy' or 'rent' chosen after the scan; the shop opens on those properties.
  final String? choice;

  @override
  State<AgentQrScannerScreen> createState() => _AgentQrScannerScreenState();
}

class _AgentQrScannerScreenState extends State<AgentQrScannerScreen>
    with SingleTickerProviderStateMixin {
  late final AgentShopService _service;
  late final AnimationController _pulseController;
  late final MobileScannerController _scannerController;
  final _manualCodeController = TextEditingController();
  late bool _isProcessing = widget.code != null;
  // Guards against mobile_scanner firing onDetect again for the same frame
  // before controller.stop() actually takes effect (camera stop is async).
  bool _scanLocked = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _service = AgentShopService(ApiClient.instance.dio);
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat(reverse: true);
    _scannerController = MobileScannerController(detectionSpeed: DetectionSpeed.noDuplicates);
    if (widget.code != null) {
      _scanLocked = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _handleCodeScanned(widget.code!, newScan: false));
    }
  }

  @override
  void dispose() {
    _pulseController.dispose();
    _scannerController.dispose();
    _manualCodeController.dispose();
    super.dispose();
  }

  void _resumeScanning() {
    _scanLocked = false;
    if (mounted) _scannerController.start();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_scanLocked) return;
    final raw = capture.barcodes.isNotEmpty ? capture.barcodes.first.rawValue : null;
    if (raw == null || raw.isEmpty) return;

    _scanLocked = true;
    _scannerController.stop();
    _handleCodeScanned(raw);
  }

  /// Parses the agent code from either a full URL or direct code string.
  String? _extractAgentCode(String input) {
    final trimmed = input.trim();
    if (trimmed.isEmpty) return null;

    // Check if it's a URL
    try {
      final uri = Uri.parse(trimmed);
      if (uri.pathSegments.contains('shop')) {
        final idx = uri.pathSegments.indexOf('shop');
        if (idx + 1 < uri.pathSegments.length) {
          return uri.pathSegments[idx + 1].toUpperCase();
        }
      }
      if (uri.queryParameters.containsKey('agentCode')) {
        return uri.queryParameters['agentCode']?.toUpperCase();
      }
      if (uri.queryParameters.containsKey('ref')) {
        return uri.queryParameters['ref']?.toUpperCase();
      }
    } catch (_) {
      // not a URI
    }

    // Direct code format (e.g. AGT-BLR-1000 or any alphanumeric code)
    return trimmed.toUpperCase();
  }

  Future<void> _handleCodeScanned(String rawInput, {bool newScan = true}) async {
    final code = _extractAgentCode(rawInput);
    if (code == null || code.isEmpty) {
      setState(() { _errorMessage = 'Invalid QR code. Please scan a valid Channel Partner QR.'; });
      return;
    }

    setState(() {
      _isProcessing = true;
      _errorMessage = null;
    });

    try {
      // 1. Fetch agent shop to verify code and check unlock status
      final shopData = await _service.getAgentShop(code);

      if (!mounted) return;

      if (newScan) {
        // First ask what they came for: Buy, Rent, Sell or Rent Out
        context.pushReplacement(RoutePaths.scanChoicePath(code, shopData.agent.shopName ?? shopData.agent.name));
        return;
      }

      if (shopData.isUnlocked) {
        // Already paid / unlocked -> go directly to shop
        context.pushReplacement(RoutePaths.agentShopPath(code, widget.choice));
        return;
      }

      // 2. The payment belongs to an account: log in first, then come back here to pay
      if (!context.read<CustomerAuthProvider>().isBuyer) {
        context.pushReplacement('${RoutePaths.buyerLogin}?from=${Uri.encodeComponent(RoutePaths.shopPayPath(code, widget.choice))}');
        return;
      }
      _showPaymentSheet(code, shopData.agent.name, shopData.agent.shopName, shopData.unlockAmount);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() { _errorMessage = errorMessageFor(e); });
      _resumeScanning();
    } catch (e) {
      if (!mounted) return;
      setState(() { _errorMessage = 'Failed to process QR code: $e'; });
      _resumeScanning();
    } finally {
      if (mounted) setState(() { _isProcessing = false; });
    }
  }

  void _showPaymentSheet(String agentCode, String agentName, String? shopName, int fee) {
    // .then() fires on any dismissal (cancel, swipe-down, or after a
    // successful unlock navigates away) — harmless to resume scanning on a
    // screen that's already being replaced, guarded by `mounted` anyway.
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) {
        bool paying = false;
        String? sheetError;

        return StatefulBuilder(
          builder: (context, setSheetState) {
            return Container(
              padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.s20, AppSpacing.lg, AppSpacing.xl),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.xl)),
              ),
              child: SafeArea(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 44,
                      height: 5,
                      decoration: BoxDecoration(
                        color: AppColors.border,
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s20),
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.primaryLight.withValues(alpha: 0.15),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.lock_open_rounded,
                        color: AppColors.primaryDark,
                        size: 36,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      'Unlock Channel Partner & Properties',
                      style: AppTextStyles.h1.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      'Scan confirmed for ${shopName ?? agentName} ($agentCode). Pay ₹$fee once to open every partner shop and every property. $agentName is then your channel partner, gets your number and helps you with every property.',
                      textAlign: TextAlign.center,
                      style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary, height: 1.45),
                    ),
                    const SizedBox(height: AppSpacing.s20),

                    // Price Card
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20, vertical: AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        boxShadow: AppColors.cardShadow,
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Access Fee',
                                style: AppTextStyles.caption.copyWith(color: AppColors.textSecondary),
                              ),
                              Text(
                                'Channel Partner Shop & Inventory',
                                style: AppTextStyles.body.copyWith(fontWeight: FontWeight.bold, color: AppColors.textPrimary),
                              ),
                            ],
                          ),
                          Text(
                            '₹$fee',
                            style: AppTextStyles.display.copyWith(fontWeight: FontWeight.bold, color: AppColors.primaryDark),
                          ),
                        ],
                      ),
                    ),

                    if (sheetError != null) ...[
                      const SizedBox(height: AppSpacing.s12),
                      Text(
                        sheetError!,
                        style: AppTextStyles.caption.copyWith(color: AppColors.errorDark, fontWeight: FontWeight.w600),
                      ),
                    ],

                    const SizedBox(height: AppSpacing.lg),
                    AppButton(
                      label: paying ? 'Processing Payment...' : 'Pay ₹$fee with Razorpay',
                      icon: Icons.payment_rounded,
                      loading: paying,
                      onPressed: paying
                          ? null
                          : () async {
                              setSheetState(() {
                                paying = true;
                                sheetError = null;
                              });

                              try {
                                // 1. Create the Razorpay order
                                final orderRes = await _service.createUnlockOrder(agentCode);

                                // If already unlocked or simulated test mode
                                final order = orderRes['order'] as Map?;
                                if (order == null) {
                                  throw const ApiException('payment_unavailable', null);
                                }

                                // 2. Pay with the real Razorpay checkout, then verify the signed payment
                                final paid = await openRazorpayCheckout(
                                  keyId: orderRes['keyId'] as String,
                                  orderId: order['id'] as String,
                                  amountPaise: (order['amount'] as num).toInt(),
                                  description: 'Unlock partner shop',
                                );
                                if (paid == null) {
                                  setSheetState(() => paying = false);
                                  return;
                                }
                                await _service.verifyUnlock(
                                  agentCode,
                                  orderId: paid.orderId,
                                  paymentId: paid.paymentId,
                                  signature: paid.signature,
                                );

                                if (!sheetContext.mounted) return;
                                Navigator.of(sheetContext).pop();

                                // 3. Navigate to Unlocked Agent Shop Screen
                                if (mounted) {
                                  context.pushReplacement(RoutePaths.agentShopPath(agentCode, widget.choice));
                                }
                              } on ApiException catch (e) {
                                setSheetState(() {
                                  paying = false;
                                  sheetError = errorMessageFor(e);
                                });
                              } catch (e) {
                                setSheetState(() {
                                  paying = false;
                                  sheetError = 'Payment failed: $e';
                                });
                              }
                            },
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    ).then((_) => _resumeScanning());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.night,
      appBar: const BackAppBar(title: Text('Scan partner QR')),
      body: Stack(children: [
        SingleChildScrollView(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Text(
                  'Point camera at the Channel Partner\'s QR Code',
                  style: AppTextStyles.body.copyWith(color: AppColors.surface),
                ),
                const SizedBox(height: AppSpacing.xl),

                // Animated Scanner Viewfinder
                Center(
                  child: AnimatedBuilder(
                    animation: _pulseController,
                    builder: (context, child) {
                      final scale = 1.0 + (_pulseController.value * 0.03);
                      return Transform.scale(
                        scale: scale,
                        child: Container(
                          width: 260,
                          height: 260,
                          decoration: BoxDecoration(
                            color: AppColors.textPrimary.withValues(alpha: 0.3),
                            borderRadius: BorderRadius.circular(AppRadius.xl),
                            border: Border.all(
                              color: AppColors.primaryLight,
                              width: 3,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.25 * _pulseController.value),
                                blurRadius: 20,
                                spreadRadius: 4,
                              ),
                            ],
                          ),
                          child: Stack(
                            alignment: Alignment.center,
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(AppRadius.xl),
                                child: SizedBox(
                                  width: 254,
                                  height: 254,
                                  child: MobileScanner(
                                    controller: _scannerController,
                                    onDetect: _onDetect,
                                    errorBuilder: (context, error, child) => Container(
                                      color: AppColors.textPrimary,
                                      alignment: Alignment.center,
                                      padding: const EdgeInsets.all(AppSpacing.s20),
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          const Icon(Icons.no_photography_outlined,
                                              color: AppColors.surface, size: 40),
                                          const SizedBox(height: AppSpacing.s12),
                                          Text(
                                            'Camera access is needed to scan a QR code. Enable it in your phone\'s app settings, or enter the code below.',
                                            textAlign: TextAlign.center,
                                            style: AppTextStyles.caption.copyWith(color: AppColors.surface),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              Positioned(
                                top: 20 + (200 * _pulseController.value),
                                left: 20,
                                right: 20,
                                child: Container(
                                  height: 2,
                                  color: AppColors.primary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),

                const SizedBox(height: AppSpacing.lg),
                Text(
                  'One payment opens every partner shop and every property.',
                  textAlign: TextAlign.center,
                  style: AppTextStyles.caption.copyWith(color: AppColors.surface.withValues(alpha: 0.6)),
                ),

                if (_errorMessage != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.s12),
                    decoration: BoxDecoration(
                      color: AppColors.error.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(color: AppColors.error),
                    ),
                    child: Text(
                      _errorMessage!,
                      style: AppTextStyles.caption.copyWith(color: AppColors.error.withValues(alpha: 0.5)),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ],

                const SizedBox(height: AppSpacing.xl),
                Divider(color: AppColors.surface.withValues(alpha: 0.15)),
                const SizedBox(height: AppSpacing.lg),

                // Manual Code / URL Entry Option
                Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    'Or enter Channel Partner Code / URL manually:',
                    style: AppTextStyles.caption.copyWith(fontWeight: FontWeight.w600, color: AppColors.surface),
                  ),
                ),
                const SizedBox(height: AppSpacing.s12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _manualCodeController,
                        style: AppTextStyles.body.copyWith(color: AppColors.surface),
                        decoration: InputDecoration(
                          hintText: 'e.g. AGT-BLR-1000',
                          hintStyle: AppTextStyles.body.copyWith(color: AppColors.surface.withValues(alpha: 0.38)),
                          filled: true,
                          fillColor: AppColors.surface.withValues(alpha: 0.08),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AppRadius.lg),
                            borderSide: BorderSide(color: AppColors.surface.withValues(alpha: 0.2)),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AppRadius.lg),
                            borderSide: BorderSide(color: AppColors.surface.withValues(alpha: 0.2)),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(AppRadius.lg),
                            borderSide: const BorderSide(color: AppColors.primaryLight),
                          ),
                          contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.md),
                        ),
                      ),
                    ),
                    const SizedBox(height: 0, width: 10),
                    ElevatedButton(
                      onPressed: _isProcessing
                          ? null
                          : () => _handleCodeScanned(_manualCodeController.text),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20, vertical: 15),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.lg)),
                      ),
                      child: _isProcessing
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text(
                              'Open',
                              style: TextStyle(fontWeight: FontWeight.bold),
                            ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        // Already scanned: the camera is not shown while the shop is looked up.
        if (widget.code != null && _isProcessing) const Positioned.fill(child: ColoredBox(color: AppColors.night, child: BrandLoader())),
      ]),
    );
  }
}
