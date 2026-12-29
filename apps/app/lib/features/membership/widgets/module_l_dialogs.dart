import 'package:flutter/material.dart';
import '../models/membership_models.dart';
import 'module_l_theme.dart';

/// DLG-80: Non-dismissible webhook confirmation overlay during payment settlement.
class ProcessingOverlay extends StatelessWidget {
  final String title;
  final String message;

  const ProcessingOverlay({
    super.key,
    this.title = 'Confirming payment',
    this.message =
        'Waiting for Razorpay webhook confirmation. Please do not close the app or press back.',
  });

  static void show(BuildContext context, {String? title, String? message}) {
    showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => ProcessingOverlay(
        title: title ?? 'Confirming payment',
        message:
            message ??
            'Waiting for Razorpay webhook confirmation. Please do not close the app or press back.',
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      child: AlertDialog(
        backgroundColor: ModuleLColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: const BorderSide(color: ModuleLColors.ink, width: 1.4),
        ),
        content: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(
                width: 38,
                height: 38,
                child: CircularProgressIndicator(
                  strokeWidth: 3.2,
                  color: ModuleLColors.ink,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16.5,
                  fontWeight: FontWeight.w800,
                  color: ModuleLColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12.6,
                  color: ModuleLColors.textSecondary,
                  height: 1.45,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// DLG-81: Payment failed dialog guaranteeing nothing unlocked and coupon released.
class PaymentFailedDialog extends StatelessWidget {
  final String reason;
  final VoidCallback onSwitchMethod;
  final VoidCallback onTryAgain;

  const PaymentFailedDialog({
    super.key,
    required this.reason,
    required this.onSwitchMethod,
    required this.onTryAgain,
  });

  static Future<void> show(
    BuildContext context, {
    required String reason,
    required VoidCallback onSwitchMethod,
    required VoidCallback onTryAgain,
  }) {
    return showDialog<void>(
      context: context,
      builder: (ctx) => PaymentFailedDialog(
        reason: reason,
        onSwitchMethod: () {
          Navigator.pop(ctx);
          onSwitchMethod();
        },
        onTryAgain: () {
          Navigator.pop(ctx);
          onTryAgain();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: ModuleLColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      title: const Text(
        'Payment didn’t go through',
        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: ModuleLColors.errorBg,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Text(
              '$reason No feature was unlocked.',
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: ModuleLColors.error,
              ),
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'Any reserved coupon has been safely released back to your account.',
            style: TextStyle(
              fontSize: 12.5,
              color: ModuleLColors.textSecondary,
              height: 1.4,
            ),
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: onSwitchMethod, child: const Text('Back')),
        ElevatedButton(
          onPressed: onTryAgain,
          style: ElevatedButton.styleFrom(
            backgroundColor: ModuleLColors.primary,
            foregroundColor: ModuleLColors.ink,
          ),
          child: const Text(
            'Try Again',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
      ],
    );
  }
}

/// DLG-83: Cancel subscription dialog stating access continues until currentPeriodEnd.
class CancelSubscriptionDialog extends StatefulWidget {
  final String planName;
  final DateTime currentPeriodEnd;
  final Future<void> Function(String reason) onConfirmCancel;

  const CancelSubscriptionDialog({
    super.key,
    required this.planName,
    required this.currentPeriodEnd,
    required this.onConfirmCancel,
  });

  static Future<void> show(
    BuildContext context, {
    required String planName,
    required DateTime currentPeriodEnd,
    required Future<void> Function(String reason) onConfirmCancel,
  }) {
    return showDialog<void>(
      context: context,
      builder: (_) => CancelSubscriptionDialog(
        planName: planName,
        currentPeriodEnd: currentPeriodEnd,
        onConfirmCancel: onConfirmCancel,
      ),
    );
  }

  @override
  State<CancelSubscriptionDialog> createState() =>
      _CancelSubscriptionDialogState();
}

class _CancelSubscriptionDialogState extends State<CancelSubscriptionDialog> {
  final _reasonCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _reasonCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final endText =
        '${widget.currentPeriodEnd.toLocal().day}/${widget.currentPeriodEnd.toLocal().month}/${widget.currentPeriodEnd.toLocal().year}';
    return AlertDialog(
      backgroundColor: ModuleLColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      title: const Text(
        'Cancel subscription?',
        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Your ${widget.planName} access continues until $endText. No further renewals will be charged.',
            style: const TextStyle(
              fontSize: 13,
              color: ModuleLColors.textSecondary,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: ModuleLColors.warningBg,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Text(
              'Your active projects and 2 communities max (PAN India + 1 onboarding city) remain intact.',
              style: TextStyle(
                fontSize: 11.8,
                fontWeight: FontWeight.w600,
                color: ModuleLColors.warning,
              ),
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _reasonCtrl,
            decoration: InputDecoration(
              hintText: 'Reason (optional)',
              isDense: true,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: _submitting ? null : () => Navigator.pop(context),
          child: const Text('Keep Plan'),
        ),
        ElevatedButton(
          onPressed: _submitting
              ? null
              : () async {
                  setState(() => _submitting = true);
                  try {
                    await widget.onConfirmCancel(_reasonCtrl.text.trim());
                    if (context.mounted) Navigator.pop(context);
                  } finally {
                    if (mounted) setState(() => _submitting = false);
                  }
                },
          style: ElevatedButton.styleFrom(
            backgroundColor: ModuleLColors.errorBg,
            foregroundColor: ModuleLColors.error,
            elevation: 0,
          ),
          child: Text(
            _submitting ? 'Cancelling...' : 'Confirm Cancel',
            style: const TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
      ],
    );
  }
}

/// DLG-84: Downgrade warning dialog listing shrinking quotas and preserving 2 communities max.
class DowngradeWarningDialog extends StatelessWidget {
  final List<ResolvedFeatureEntitlementModel> currentFeatures;
  final VoidCallback onContinue;

  const DowngradeWarningDialog({
    super.key,
    required this.currentFeatures,
    required this.onContinue,
  });

  static Future<void> show(
    BuildContext context, {
    required List<ResolvedFeatureEntitlementModel> currentFeatures,
    required VoidCallback onContinue,
  }) {
    return showDialog<void>(
      context: context,
      builder: (ctx) => DowngradeWarningDialog(
        currentFeatures: currentFeatures,
        onContinue: () {
          Navigator.pop(ctx);
          onContinue();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final quotaItems = currentFeatures
        .where((f) => f.featureKey != 'community.max_joined_hubs')
        .take(5)
        .toList();

    return AlertDialog(
      backgroundColor: ModuleLColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      title: const Text(
        'Plan change notice',
        style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Downgrading reverts active plan boosts and quotas to Free Tier defaults:',
            style: TextStyle(
              fontSize: 12.8,
              color: ModuleLColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 10),
          for (final item in quotaItems)
            Padding(
              padding: const EdgeInsets.only(bottom: 5),
              child: Text(
                '• ${humanizeFeatureKey(item.featureKey)}: currently ${item.rawValue == '-1' ? 'Unlimited' : item.rawValue}',
                style: const TextStyle(
                  fontSize: 12.2,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          const Padding(
            padding: EdgeInsets.only(top: 4),
            child: Text(
              '• Communities: 2 max (PAN India + 1 onboarding city) preserved',
              style: TextStyle(
                fontSize: 12.2,
                fontWeight: FontWeight.w800,
                color: ModuleLColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Go Back'),
        ),
        ElevatedButton(
          onPressed: onContinue,
          style: ElevatedButton.styleFrom(
            backgroundColor: ModuleLColors.primary,
            foregroundColor: ModuleLColors.ink,
          ),
          child: const Text(
            'Continue',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
      ],
    );
  }
}

/// DLG-86: Confirm Boost dialog before Razorpay handoff.
class ConfirmBoostDialog extends StatelessWidget {
  final String title;
  final String description;
  final String priceLabel;
  final VoidCallback onConfirm;

  const ConfirmBoostDialog({
    super.key,
    required this.title,
    required this.description,
    required this.priceLabel,
    required this.onConfirm,
  });

  static Future<void> show(
    BuildContext context, {
    required String title,
    required String description,
    required String priceLabel,
    required VoidCallback onConfirm,
  }) {
    return showDialog<void>(
      context: context,
      builder: (ctx) => ConfirmBoostDialog(
        title: title,
        description: description,
        priceLabel: priceLabel,
        onConfirm: () {
          Navigator.pop(ctx);
          onConfirm();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      backgroundColor: ModuleLColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
      ),
      content: Text(
        description,
        style: const TextStyle(
          fontSize: 13,
          color: ModuleLColors.textSecondary,
          height: 1.45,
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          onPressed: onConfirm,
          style: ElevatedButton.styleFrom(
            backgroundColor: ModuleLColors.primary,
            foregroundColor: ModuleLColors.ink,
          ),
          child: Text(
            'Pay $priceLabel',
            style: const TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
      ],
    );
  }
}

/// DLG-87: Feature Locked / Quota Reached paywall bottom sheet triggered globally on 403.
class FeatureLockedSheet extends StatelessWidget {
  final FeatureLockedPayload payload;
  final VoidCallback onUpgradeTap;

  const FeatureLockedSheet({
    super.key,
    required this.payload,
    required this.onUpgradeTap,
  });

  static Future<void> show(
    BuildContext context, {
    required FeatureLockedPayload payload,
    required VoidCallback onUpgradeTap,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      backgroundColor: ModuleLColors.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => FeatureLockedSheet(
        payload: payload,
        onUpgradeTap: () {
          Navigator.pop(ctx);
          onUpgradeTap();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasUsage = payload.usedCount != null && payload.limitValue != null;
    final featureLabel = payload.featureKey != null
        ? humanizeFeatureKey(payload.featureKey!)
        : 'Feature Access Locked';
    final progress = hasUsage && payload.limitValue! > 0
        ? (payload.usedCount! / payload.limitValue!).clamp(0.0, 1.0)
        : 1.0;

    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: ModuleLColors.borderStrong,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                const ModuleLStatusPill(
                  label: 'DLG-87 · Upgrade Required',
                  tone: ModuleLPillTone.warning,
                ),
                const Spacer(),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close_rounded, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              featureLabel,
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: ModuleLColors.textPrimary,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              payload.upgradePrompt,
              style: const TextStyle(
                fontSize: 13,
                color: ModuleLColors.textSecondary,
                height: 1.45,
              ),
            ),
            if (hasUsage) ...[
              const SizedBox(height: 14),
              ModuleLCard(
                color: ModuleLColors.canvas,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          'Current Usage',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          '${payload.usedCount} / ${payload.limitValue}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w900,
                            color: ModuleLColors.error,
                            fontFeatures: ModuleLMoney.tabular,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(999),
                      child: LinearProgressIndicator(
                        value: progress,
                        minHeight: 7,
                        backgroundColor: ModuleLColors.secondaryBg,
                        valueColor: const AlwaysStoppedAnimation<Color>(
                          ModuleLColors.error,
                        ),
                      ),
                    ),
                    if (payload.resetAt != null &&
                        payload.resetAt!.trim().isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(
                        'Resets: ${payload.resetAt}',
                        style: const TextStyle(
                          fontSize: 11.2,
                          color: ModuleLColors.textMuted,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            const SizedBox(height: 12),
            const Text(
              '• Keeps 2 communities max (PAN India + 1 onboarding city)\n• Instant quota activation after Razorpay webhook confirmation',
              style: TextStyle(
                fontSize: 11.8,
                color: ModuleLColors.textSecondary,
                height: 1.5,
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: ModuleLSecondaryButton(
                    label: 'Maybe later',
                    onPressed: () => Navigator.pop(context),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: ModuleLPrimaryButton(
                    label: 'Upgrade Plan',
                    onPressed: onUpgradeTap,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// DLG-88: Available Offers & Coupons bottom sheet synced from backend offers when available.
class OffersSheet extends StatelessWidget {
  final List<CouponOfferModel> offers;
  final int cartBasePaise;
  final MembershipRole role;
  final ValueChanged<String> onApplyCode;

  const OffersSheet({
    super.key,
    required this.offers,
    required this.cartBasePaise,
    required this.role,
    required this.onApplyCode,
  });

  static Future<void> show(
    BuildContext context, {
    required List<CouponOfferModel> offers,
    required int cartBasePaise,
    required MembershipRole role,
    required ValueChanged<String> onApplyCode,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      backgroundColor: ModuleLColors.surface,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => OffersSheet(
        offers: offers,
        cartBasePaise: cartBasePaise,
        role: role,
        onApplyCode: (code) {
          Navigator.pop(ctx);
          onApplyCode(code);
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: ModuleLColors.borderStrong,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 12),
            const ModuleLStatusPill(
              label: 'DLG-88 · Offers & Coupons',
              tone: ModuleLPillTone.gold,
            ),
            const SizedBox(height: 8),
            Text(
              '${role.displayLabel} Promo Offers',
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 10),
            if (offers.isEmpty)
              const ModuleLCard(
                color: ModuleLColors.canvas,
                child: Text(
                  'No public coupon feed is published right now. Enter any promo code directly on the Checkout screen to validate live savings against your selected plan.',
                  style: TextStyle(
                    fontSize: 12.6,
                    color: ModuleLColors.textSecondary,
                    height: 1.45,
                  ),
                ),
              )
            else
              ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 360),
                child: ListView.separated(
                  shrinkWrap: true,
                  itemCount: offers.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (_, index) {
                    final o = offers[index];
                    final expired =
                        o.validUntil != null && o.validUntil!.isBefore(now);
                    final roleOk =
                        o.applicableTargetRole == null ||
                        o.applicableTargetRole == 'BOTH' ||
                        o.applicableTargetRole == role.apiValue;
                    final minOk =
                        o.minOrderPaise == null ||
                        cartBasePaise >= o.minOrderPaise!;
                    final eligible = !expired && roleOk && minOk;
                    final blockReason = expired
                        ? 'Expired'
                        : (!roleOk
                              ? '${o.applicableTargetRole} only'
                              : (!minOk
                                    ? 'Min ${ModuleLMoney.formatPaise(o.minOrderPaise!)}'
                                    : null));

                    return ModuleLCard(
                      color: eligible
                          ? ModuleLColors.surface
                          : ModuleLColors.canvas,
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                ModuleLStatusPill(
                                  label: o.code,
                                  tone: eligible
                                      ? ModuleLPillTone.gold
                                      : ModuleLPillTone.muted,
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  o.title,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                if (o.description != null) ...[
                                  const SizedBox(height: 2),
                                  Text(
                                    o.description!,
                                    style: const TextStyle(
                                      fontSize: 11.8,
                                      color: ModuleLColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(width: 10),
                          if (eligible)
                            ElevatedButton(
                              onPressed: () => onApplyCode(o.code),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: ModuleLColors.primary,
                                foregroundColor: ModuleLColors.ink,
                                elevation: 0,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 8,
                                ),
                                minimumSize: Size.zero,
                              ),
                              child: const Text(
                                'Apply',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            )
                          else
                            ModuleLStatusPill(
                              label: blockReason ?? 'Ineligible',
                              tone: ModuleLPillTone.error,
                            ),
                        ],
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}
