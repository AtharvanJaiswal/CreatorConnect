import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_dialogs.dart';
import '../../widgets/module_l_theme.dart';
import '../shared/payment_history_screen.dart';
import 'brand_billing_profile_screen.dart';
import 'brand_plans_screen.dart';

/// L04 (Brand): Active Brand Subscription lifecycle banner, B2B billing entry, and live Brand quotas.
class BrandSubscriptionScreen extends ConsumerStatefulWidget {
  const BrandSubscriptionScreen({super.key});

  @override
  ConsumerState<BrandSubscriptionScreen> createState() =>
      _BrandSubscriptionScreenState();
}

class _BrandSubscriptionScreenState
    extends ConsumerState<BrandSubscriptionScreen> {
  String? _bannerNotice;

  Future<void> _handleCancel(UserSubscriptionModel sub) async {
    await CancelSubscriptionDialog.show(
      context,
      planName: sub.planName ?? 'Brand Plan',
      currentPeriodEnd: sub.currentPeriodEnd,
      onConfirmCancel: (reason) async {
        await ref
            .read(membershipRepositoryProvider)
            .cancelSubscription(
              subscriptionId: sub.id,
              reason: reason.isEmpty ? null : reason,
            );
        ref.invalidate(mySubscriptionProvider);
        ref.invalidate(entitlementsProvider);
        if (mounted) {
          setState(() {
            _bannerNotice =
                'Cancellation scheduled. Your Brand plan access continues until period end.';
          });
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final subAsync = ref.watch(mySubscriptionProvider);
    final entAsync = ref.watch(entitlementsProvider);

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Brand Subscription',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          IconButton(
            tooltip: 'Payment History',
            icon: const Icon(Icons.receipt_long_outlined),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const PaymentHistoryScreen()),
              );
            },
          ),
        ],
      ),
      body: subAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load Brand subscription',
          message: err.toString(),
          onRetry: () {
            ref.invalidate(mySubscriptionProvider);
            ref.invalidate(entitlementsProvider);
          },
        ),
        data: (bundle) {
          final active = bundle.active;
          final ent = entAsync.valueOrNull;
          final brandFeatures =
              ent?.features.values
                  .where(
                    (f) =>
                        f.featureKey.startsWith('brand.') ||
                        f.featureKey == 'community.max_joined_hubs',
                  )
                  .toList() ??
              const [];

          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(mySubscriptionProvider);
              ref.invalidate(entitlementsProvider);
              await ref.read(mySubscriptionProvider.future);
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                if (bundle.isOfflineCache || (ent?.isOfflineCache ?? false))
                  const ModuleLOfflineBanner(),
                if (_bannerNotice != null) ...[
                  ModuleLCard(
                    color: ModuleLColors.successBg,
                    child: Text(
                      _bannerNotice!,
                      style: const TextStyle(
                        fontSize: 12.2,
                        fontWeight: FontWeight.w700,
                        color: ModuleLColors.success,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                ModuleLCard(
                  color: ModuleLColors.ink,
                  borderColor: ModuleLColors.ink,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          ModuleLStatusPill(
                            label: active?.status.displayLabel ?? 'Free Tier',
                            tone: active == null
                                ? ModuleLPillTone.muted
                                : (active.status == SubscriptionStatus.pastDue
                                      ? ModuleLPillTone.error
                                      : ModuleLPillTone.gold),
                          ),
                          const Spacer(),
                          Text(
                            active?.autoRenew == true
                                ? 'Auto-renew on'
                                : 'Prepaid / Manual',
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: Color(0xFFCFC6BC),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        active?.planName ??
                            ent?.subscription?.planName ??
                            'Brand Free Tier',
                        style: const TextStyle(
                          fontSize: 21,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        active != null
                            ? 'Valid until ${active.currentPeriodEnd.toLocal().day}/${active.currentPeriodEnd.toLocal().month}/${active.currentPeriodEnd.toLocal().year}'
                            : 'Default Brand limits · 2 communities max (PAN India + 1 city)',
                        style: const TextStyle(
                          fontSize: 12.2,
                          color: Color(0xFFCFC6BC),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (active != null) ...[
                  StatusBanner(
                    status: active.status,
                    currentPeriodEnd: active.currentPeriodEnd,
                    cancelAtPeriodEnd: active.cancelAtPeriodEnd,
                    actionLabel: active.status == SubscriptionStatus.pastDue
                        ? 'Renew'
                        : null,
                    onActionTap: active.status == SubscriptionStatus.pastDue
                        ? () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => const BrandPlansScreen(),
                            ),
                          )
                        : null,
                  ),
                  const SizedBox(height: 12),
                ],
                ModuleLCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Brand Usage Quotas',
                              style: TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          ModuleLStatusPill(
                            label: 'Max 2 Communities',
                            tone: ModuleLPillTone.info,
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (entAsync.isLoading)
                        const LinearProgressIndicator(minHeight: 3)
                      else if (brandFeatures.isEmpty)
                        const Text(
                          'Quota details will load once your entitlements sync.',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: ModuleLColors.textSecondary,
                          ),
                        )
                      else
                        for (final feat in brandFeatures)
                          QuotaProgressBar(feature: feat),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: ModuleLPrimaryButton(
                        label: active == null ? 'Upgrade Plan' : 'Change Plan',
                        onPressed: () {
                          if (active != null) {
                            DowngradeWarningDialog.show(
                              context,
                              currentFeatures: brandFeatures,
                              onContinue: () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => const BrandPlansScreen(),
                                ),
                              ),
                            );
                          } else {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => const BrandPlansScreen(),
                              ),
                            );
                          }
                        },
                      ),
                    ),
                    if (active != null && !active.cancelAtPeriodEnd) ...[
                      const SizedBox(width: 10),
                      Expanded(
                        child: ModuleLSecondaryButton(
                          label: 'Cancel Plan',
                          isDanger: true,
                          onPressed: () => _handleCancel(active),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 10),
                ModuleLSecondaryButton(
                  label: 'B2B GSTIN, Billing Profile & Team Seats (B09)',
                  icon: Icons.apartment_outlined,
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const BrandBillingProfileScreen(),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                ModuleLSecondaryButton(
                  label: 'View Payment History & Invoices (L05)',
                  icon: Icons.receipt_long_outlined,
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const PaymentHistoryScreen(),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
