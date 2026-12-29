import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_dialogs.dart';
import '../../widgets/module_l_theme.dart';
import '../shared/checkout_screen.dart';
import 'creator_subscription_screen.dart';

/// L01 (Creator): Live Creator Membership Plans & Benefits loaded from `/api/v1/subscriptions/plans?targetRole=CREATOR`.
class CreatorPlansScreen extends ConsumerStatefulWidget {
  const CreatorPlansScreen({super.key});

  @override
  ConsumerState<CreatorPlansScreen> createState() => _CreatorPlansScreenState();
}

class _CreatorPlansScreenState extends ConsumerState<CreatorPlansScreen> {
  BillingCycle _cycle = BillingCycle.monthly;
  String? _selectedPlanId;

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(membershipRoleProvider);
    final plansAsync = ref.watch(plansProvider);
    final subAsync = ref.watch(mySubscriptionProvider);
    final entAsync = ref.watch(entitlementsProvider);

    if (role == MembershipRole.brand) {
      return Scaffold(
        backgroundColor: ModuleLColors.canvas,
        appBar: AppBar(
          backgroundColor: ModuleLColors.canvas,
          title: const Text('Creator Plans'),
        ),
        body: const ModuleLEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Creator Workspace Only',
          subtitle:
              'Switch to a Creator profile in Settings to view Creator membership plans.',
        ),
      );
    }

    final activePlanCode = subAsync.valueOrNull?.active?.planCode;
    final activeFeatures =
        entAsync.valueOrNull?.features.values.toList() ?? const [];

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Creator Plans',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
            Text(
              'Unlock higher pitch quotas & fee discounts',
              style: TextStyle(
                fontSize: 11.8,
                color: ModuleLColors.textSecondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => const CreatorSubscriptionScreen(),
                ),
              );
            },
            child: const Text(
              'My Plan',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                color: ModuleLColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
      body: plansAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load Creator plans',
          message: err.toString(),
          onRetry: () => ref.invalidate(plansProvider),
        ),
        data: (plans) {
          final creatorPlans = plans
              .where(
                (p) =>
                    p.targetRole.toUpperCase() == 'CREATOR' ||
                    p.targetRole.toUpperCase() == 'BOTH',
              )
              .toList();

          if (creatorPlans.isEmpty) {
            return ModuleLEmptyState(
              icon: Icons.workspace_premium_outlined,
              title: 'No Creator plans published yet',
              subtitle:
                  'Plans configured as ACTIVE in the Admin Console will appear here automatically. Your Free Tier entitlements (including 2 communities max) remain active.',
              actionLabel: 'View My Current Quotas',
              onAction: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => const CreatorSubscriptionScreen(),
                ),
              ),
            );
          }

          final selectedPlan = _resolveSelectedPlan(creatorPlans);

          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(plansProvider);
              await ref.read(plansProvider.future);
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                if (subAsync.valueOrNull?.isOfflineCache == true)
                  const ModuleLOfflineBanner(),
                SegmentedButton<BillingCycle>(
                  segments: const [
                    ButtonSegment(
                      value: BillingCycle.monthly,
                      label: Text('Monthly'),
                    ),
                    ButtonSegment(
                      value: BillingCycle.yearly,
                      label: Text('Yearly'),
                    ),
                  ],
                  selected: {_cycle},
                  onSelectionChanged: (sel) {
                    if (sel.isNotEmpty) {
                      setState(() => _cycle = sel.first);
                    }
                  },
                ),
                const SizedBox(height: 14),
                for (final plan in creatorPlans) ...[
                  Builder(
                    builder: (context) {
                      final ver = plan.versionForCycle(_cycle);
                      final isSelected = selectedPlan?.id == plan.id;
                      final isCurrent =
                          activePlanCode != null && activePlanCode == plan.code;
                      return PlanCard(
                        plan: plan,
                        version: ver,
                        isSelected: isSelected,
                        isCurrentPlan: isCurrent,
                        onSelect: () {
                          if ((ver?.pricePaise ?? 0) == 0 &&
                              activePlanCode != null) {
                            DowngradeWarningDialog.show(
                              context,
                              currentFeatures: activeFeatures,
                              onContinue: () {
                                setState(() => _selectedPlanId = plan.id);
                              },
                            );
                            return;
                          }
                          setState(() => _selectedPlanId = plan.id);
                        },
                      );
                    },
                  ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
          );
        },
      ),
      bottomNavigationBar: plansAsync.maybeWhen(
        data: (plans) {
          final creatorPlans = plans
              .where(
                (p) =>
                    p.targetRole.toUpperCase() == 'CREATOR' ||
                    p.targetRole.toUpperCase() == 'BOTH',
              )
              .toList();
          final selectedPlan = _resolveSelectedPlan(creatorPlans);
          final selectedVer = selectedPlan?.versionForCycle(_cycle);
          if (selectedPlan == null || selectedVer == null) return null;
          return SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
              decoration: const BoxDecoration(
                color: ModuleLColors.surface,
                border: Border(top: BorderSide(color: ModuleLColors.border)),
              ),
              child: ModuleLPrimaryButton(
                label:
                    'Continue with ${selectedPlan.name} · ${ModuleLMoney.formatPaise(selectedVer.pricePaise, currency: selectedVer.currency)}',
                onPressed: () {
                  ref
                      .read(checkoutControllerProvider.notifier)
                      .selectPlan(selectedPlan, cycle: _cycle);
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const CheckoutScreen()),
                  );
                },
              ),
            ),
          );
        },
        orElse: () => null,
      ),
    );
  }

  SubscriptionPlanModel? _resolveSelectedPlan(
    List<SubscriptionPlanModel> plans,
  ) {
    if (plans.isEmpty) return null;
    if (_selectedPlanId != null) {
      for (final p in plans) {
        if (p.id == _selectedPlanId) return p;
      }
    }
    for (final p in plans) {
      if (p.isPopular) return p;
    }
    for (final p in plans) {
      if ((p.versionForCycle(_cycle)?.pricePaise ?? 0) > 0) return p;
    }
    return plans.first;
  }
}
