import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_theme.dart';
import '../brand/brand_subscription_screen.dart';
import '../creator/creator_subscription_screen.dart';
import 'payment_history_screen.dart';

/// L03 & DLG-82: Payment Result screen confirming backend webhook settlement.
class PaymentResultScreen extends ConsumerWidget {
  const PaymentResultScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(membershipRoleProvider);
    final state = ref.watch(checkoutControllerProvider);
    final planName =
        state.confirmedSubscription?.planName ??
        state.plan?.name ??
        'CreatorConnect Plan';
    final checkout = state.lastCheckout;
    final amountPaise = checkout?.finalPayablePaise ?? state.netPayablePaise;
    final currency = checkout?.currency ?? 'INR';

    final isSuccess = state.phase == CheckoutPhase.succeeded;
    final isPending = state.phase == CheckoutPhase.pendingWebhook;

    if (isSuccess) {
      return Scaffold(
        backgroundColor: ModuleLColors.ink,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                const Spacer(),
                Container(
                  width: 72,
                  height: 72,
                  decoration: const BoxDecoration(
                    color: ModuleLColors.primary,
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.check_rounded,
                    size: 36,
                    color: ModuleLColors.ink,
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  'You’re on $planName',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Webhook confirmation complete. All upgraded quotas and your 2-community access are live immediately.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13.2,
                    color: Color(0xFFCFC6BC),
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 22),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.14),
                    ),
                  ),
                  child: Column(
                    children: [
                      _darkRow(
                        'Subscription ID',
                        checkout?.subscriptionId ??
                            state.confirmedSubscription?.id ??
                            'Confirmed',
                      ),
                      if (state.paymentId != null)
                        _darkRow('Payment Ref', state.paymentId!),
                      _darkRow(
                        'Amount Paid',
                        ModuleLMoney.formatPaise(
                          amountPaise,
                          currency: currency,
                          showDecimals: true,
                        ),
                      ),
                      _darkRow(
                        'Status',
                        state.confirmedSubscription?.status.displayLabel ??
                            'Active',
                      ),
                    ],
                  ),
                ),
                const Spacer(),
                ModuleLPrimaryButton(
                  label: 'Go to Subscription (L04)',
                  onPressed: () {
                    ref.read(checkoutControllerProvider.notifier).resetResult();
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (_) => role == MembershipRole.brand
                            ? const BrandSubscriptionScreen()
                            : const CreatorSubscriptionScreen(),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 10),
                ModuleLSecondaryButton(
                  label: 'View Payment History (L05)',
                  onPressed: () {
                    ref.read(checkoutControllerProvider.notifier).resetResult();
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const PaymentHistoryScreen(),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text('Payment Status'),
      ),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            ModuleLCard(
              child: Column(
                children: [
                  CircleAvatar(
                    radius: 28,
                    backgroundColor: isPending
                        ? ModuleLColors.warningBg
                        : ModuleLColors.errorBg,
                    child: Icon(
                      isPending
                          ? Icons.hourglass_top_rounded
                          : Icons.error_outline_rounded,
                      color: isPending
                          ? ModuleLColors.warning
                          : ModuleLColors.error,
                      size: 28,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    isPending
                        ? 'Awaiting Bank Confirmation'
                        : 'Payment Did Not Complete',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    state.errorMessage ??
                        (isPending
                            ? 'We have not received the final webhook confirmation yet. Check Payment History in a moment.'
                            : 'No feature was unlocked and any reserved coupon was released.'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13,
                      color: ModuleLColors.textSecondary,
                      height: 1.45,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            ModuleLPrimaryButton(
              label: isPending
                  ? 'Check Payment History (L05)'
                  : 'Back to Checkout (L02)',
              onPressed: () {
                if (isPending) {
                  Navigator.pushReplacement(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const PaymentHistoryScreen(),
                    ),
                  );
                } else {
                  Navigator.pop(context);
                }
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _darkRow(String label, String val) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Row(
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: Color(0xFFA89F95)),
          ),
          const Spacer(),
          Flexible(
            child: Text(
              val,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12.2,
                fontWeight: FontWeight.w700,
                color: Colors.white,
                fontFeatures: ModuleLMoney.tabular,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
