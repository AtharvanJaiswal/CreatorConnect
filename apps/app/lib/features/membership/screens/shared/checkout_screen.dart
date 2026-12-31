import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_dialogs.dart';
import '../../widgets/module_l_theme.dart';
import 'payment_result_screen.dart';

/// L02: Membership Checkout Screen (Shared Creator & Brand).
/// Displays Order Summary, Coupon/Offers (DLG-88), GST math, optional Brand GSTIN,
/// and hands off directly to native Razorpay checkout (`DLG-79`) -> `DLG-80` webhook polling.
class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  final _gstinCtrl = TextEditingController();
  bool _overlayOpen = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_prefillBrandGstin);
  }

  Future<void> _prefillBrandGstin() async {
    if (!mounted) return;
    final role = ref.read(membershipRoleProvider);
    if (role != MembershipRole.brand) return;
    try {
      final company = await ProfileRepositoryImpl.instance.getCompanyDetails();
      final gst = (company.gstNumber ?? '').trim().toUpperCase();
      if (gst.isNotEmpty && mounted) {
        _gstinCtrl.text = gst;
        ref
            .read(checkoutControllerProvider.notifier)
            .setBrandGstin(enabled: true, gstin: gst);
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _gstinCtrl.dispose();
    super.dispose();
  }

  void _showProcessingOverlay() {
    if (!mounted || _overlayOpen) return;
    _overlayOpen = true;
    ProcessingOverlay.show(context);
  }

  void _hideProcessingOverlay() {
    if (!mounted || !_overlayOpen) return;
    _overlayOpen = false;
    if (Navigator.of(context, rootNavigator: true).canPop()) {
      Navigator.of(context, rootNavigator: true).pop();
    }
  }

  Future<void> _handlePay() async {
    final ctrl = ref.read(checkoutControllerProvider.notifier);
    final phase = await ctrl.startPayment(
      onShowProcessingOverlay: _showProcessingOverlay,
      onHideProcessingOverlay: _hideProcessingOverlay,
    );
    if (!mounted) return;

    if (phase == CheckoutPhase.failed) {
      final err =
          ref.read(checkoutControllerProvider).errorMessage ??
          'Payment did not complete.';
      await PaymentFailedDialog.show(
        context,
        reason: err,
        onSwitchMethod: () {},
        onTryAgain: _handlePay,
      );
      return;
    }

    if (phase == CheckoutPhase.succeeded ||
        phase == CheckoutPhase.pendingWebhook) {
      await Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const PaymentResultScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(membershipRoleProvider);
    final state = ref.watch(checkoutControllerProvider);
    final offersAsync = ref.watch(publicOffersProvider);
    final plan = state.plan;
    final version = state.version;

    if (plan == null || version == null) {
      return Scaffold(
        backgroundColor: ModuleLColors.canvas,
        appBar: AppBar(
          backgroundColor: ModuleLColors.canvas,
          title: const Text('Checkout'),
        ),
        body: ModuleLEmptyState(
          icon: Icons.workspace_premium_outlined,
          title: 'Select a plan first',
          subtitle: 'Choose a ${role.displayLabel} membership plan to continue to checkout.',
          actionLabel: 'Browse Plans',
          onAction: () => Navigator.pop(context),
        ),
      );
    }

    final currency = version.currency;
    final hasLocalCouponOverride =
        state.couponPreview != null &&
        state.couponPreview!.valid &&
        state.discountPaise > 0 &&
        (state.couponPreview!.razorpayOfferId == null ||
            state.couponPreview!.razorpayOfferId!.trim().isEmpty);
    final rawMode = version.billingMode == BillingMode.hybrid
        ? (state.preferredBillingMode ?? BillingMode.prepaidOrder)
        : version.billingMode;
    final effectiveMode =
        (rawMode == BillingMode.recurringMandate && hasLocalCouponOverride)
            ? BillingMode.prepaidOrder
            : rawMode;
    final isZero = state.netPayablePaise == 0;
    final appliedCode =
        state.couponPreview?.appliedCouponCode ??
        state.couponPreview?.code ??
        '';
    final discountLabelSuffix =
        (state.couponPreview?.discountLabel ?? '').trim().isNotEmpty
            ? ' · ${state.couponPreview!.discountLabel!.trim()}'
            : '';

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Checkout',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
            Text(
              '${plan.name} · ${version.billingCycle.shortLabel}',
              style: const TextStyle(
                fontSize: 12,
                color: ModuleLColors.textSecondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          if (version.billingMode == BillingMode.hybrid &&
              !hasLocalCouponOverride) ...[
            ModuleLCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Billing Mode',
                    style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 8),
                  SegmentedButton<BillingMode>(
                    segments: const [
                      ButtonSegment(
                        value: BillingMode.prepaidOrder,
                        label: Text('One-time Prepaid'),
                      ),
                      ButtonSegment(
                        value: BillingMode.recurringMandate,
                        label: Text('Auto-renew'),
                      ),
                    ],
                    selected: {effectiveMode},
                    onSelectionChanged: (sel) {
                      if (sel.isNotEmpty) {
                        ref
                            .read(checkoutControllerProvider.notifier)
                            .setPreferredBillingMode(sel.first);
                      }
                    },
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
          CouponInputBox(
            initialCode: state.couponCode,
            preview: state.couponPreview,
            errorText: state.couponError,
            isValidating: state.phase == CheckoutPhase.validatingCoupon,
            onApply: (code) =>
                ref.read(checkoutControllerProvider.notifier).applyCoupon(code),
            onClear: () =>
                ref.read(checkoutControllerProvider.notifier).clearCoupon(),
            onOpenOffers: () => OffersSheet.show(
              context,
              offers: offersAsync.valueOrNull ?? const [],
              cartBasePaise: state.basePricePaise,
              role: role,
              onApplyCode: (code) => ref
                  .read(checkoutControllerProvider.notifier)
                  .applyCoupon(code),
            ),
          ),
          const SizedBox(height: 12),
          if (role == MembershipRole.brand) ...[
            ModuleLCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text(
                      'Include Company GSTIN on Tax Invoice',
                      style: TextStyle(
                        fontSize: 13.2,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    subtitle: const Text(
                      'Required for B2B GST input credit',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: ModuleLColors.textSecondary,
                      ),
                    ),
                    value: state.useBrandGstin,
                    onChanged: (v) => ref
                        .read(checkoutControllerProvider.notifier)
                        .setBrandGstin(enabled: v),
                  ),
                  if (state.useBrandGstin) ...[
                    const SizedBox(height: 8),
                    TextField(
                      controller: _gstinCtrl,
                      textCapitalization: TextCapitalization.characters,
                      decoration: InputDecoration(
                        labelText: '15-char Company GSTIN',
                        hintText: 'e.g. 29ABCDE1234F1Z5',
                        isDense: true,
                        filled: true,
                        fillColor: ModuleLColors.canvas,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      onChanged: (val) => ref
                          .read(checkoutControllerProvider.notifier)
                          .setBrandGstin(gstin: val.trim().toUpperCase()),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
          FeeBreakdownCard(
            title: 'Order Summary',
            rows: [
              FeeBreakdownRow(
                label: state.discountPaise > 0
                    ? 'Original Price (${plan.name})'
                    : '${plan.name} (${version.billingCycle.shortLabel})',
                value: ModuleLMoney.formatPaise(
                  state.basePricePaise,
                  currency: currency,
                  showDecimals: true,
                ),
                strikethrough: state.discountPaise > 0,
              ),
              if (state.discountPaise > 0) ...[
                FeeBreakdownRow(
                  label: 'Coupon ($appliedCode$discountLabelSuffix)',
                  value:
                      '-${ModuleLMoney.formatPaise(state.discountPaise, currency: currency, showDecimals: true)}',
                  valueColor: ModuleLColors.success,
                ),
                FeeBreakdownRow(
                  label: 'Remaining Amount',
                  value: ModuleLMoney.formatPaise(
                    state.discountedPricePaise,
                    currency: currency,
                    showDecimals: true,
                  ),
                ),
              ],
              FeeBreakdownRow(
                label: version.gstInclusive
                    ? 'GST (included in price)'
                    : (state.effectiveGstBps != null
                          ? 'GST (${ModuleLMoney.formatBpsAsPercent(state.effectiveGstBps!)})'
                          : 'GST'),
                value: ModuleLMoney.formatPaise(
                  state.taxPaise,
                  currency: currency,
                  showDecimals: true,
                ),
              ),
              FeeBreakdownRow(
                label: 'You Pay',
                value: ModuleLMoney.formatPaise(
                  state.netPayablePaise,
                  currency: currency,
                  showDecimals: true,
                ),
                isEmphasized: true,
              ),
            ],
            footerNote: hasLocalCouponOverride
                ? 'Promo discount applied: Razorpay will charge the exact remaining payable via a one-time prepaid order.'
                : 'All pricing, discounts, and tax values are validated live by CreatorPeep servers before payment.',
          ),
          const SizedBox(height: 12),
          if (!isZero) RazorpayHandoffCard(billingMode: effectiveMode),
        ],
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
          decoration: const BoxDecoration(
            color: ModuleLColors.surface,
            border: Border(top: BorderSide(color: ModuleLColors.border)),
          ),
          child: ModuleLPrimaryButton(
            label: isZero
                ? 'Activate for ₹0'
                : 'Pay ${ModuleLMoney.formatPaise(state.netPayablePaise, currency: currency, showDecimals: true)}',
            isLoading: state.isBusy,
            onPressed: state.isBusy ? null : _handlePay,
          ),
        ),
      ),
    );
  }
}
