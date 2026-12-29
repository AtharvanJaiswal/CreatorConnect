import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_dialogs.dart';
import '../../widgets/module_l_theme.dart';
import '../shared/checkout_screen.dart';
import 'brand_plans_screen.dart';

/// L06 (Brand): Featured Brief Boost screen backed by `brand.verified_badge_priority`
/// entitlement and any active backend boost SKUs (`code` containing `boost`).
class BoostBriefScreen extends ConsumerStatefulWidget {
  final String? briefTitle;

  const BoostBriefScreen({super.key, this.briefTitle});

  @override
  ConsumerState<BoostBriefScreen> createState() => _BoostBriefScreenState();
}

class _BoostBriefScreenState extends ConsumerState<BoostBriefScreen> {
  String? _selectedPlanId;

  @override
  Widget build(BuildContext context) {
    final plansAsync = ref.watch(plansProvider);
    final entAsync = ref.watch(entitlementsProvider);
    final priorityEnt =
        entAsync.valueOrNull?.features['brand.verified_badge_priority'];
    final priorityIncluded = priorityEnt?.isBooleanEnabled ?? false;

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Boost Brief',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
            Text(
              'Featured Placement in Creator Feed',
              style: TextStyle(
                fontSize: 11.8,
                color: ModuleLColors.textSecondary,
              ),
            ),
          ],
        ),
      ),
      body: plansAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load brief boost options',
          message: err.toString(),
          onRetry: () => ref.invalidate(plansProvider),
        ),
        data: (plans) {
          final boostPlans = plans
              .where((p) => p.code.toLowerCase().contains('boost'))
              .toList();
          SubscriptionPlanModel? selectedBoost;
          if (boostPlans.isNotEmpty) {
            selectedBoost = boostPlans.firstWhere(
              (p) => p.id == _selectedPlanId,
              orElse: () => boostPlans.first,
            );
          }

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const Text(
                'LIVE BRIEF PREVIEW',
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w800,
                  color: ModuleLColors.textMuted,
                  letterSpacing: 0.9,
                ),
              ),
              const SizedBox(height: 8),
              ModuleLCard(
                color: const Color(0xFFFFFCF3),
                borderColor: ModuleLColors.primary,
                borderWidth: 1.5,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const ModuleLStatusPill(
                          label: 'Featured Brief',
                          tone: ModuleLPillTone.gold,
                        ),
                        const Spacer(),
                        ModuleLStatusPill(
                          label: priorityIncluded
                              ? 'Priority Active'
                              : 'Standard',
                          tone: priorityIncluded
                              ? ModuleLPillTone.success
                              : ModuleLPillTone.muted,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      widget.briefTitle ?? 'Paid Creator Brief',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Pinned in creator campaign feeds and prioritized in eligible pitch recommendations.',
                      style: TextStyle(
                        fontSize: 12.2,
                        color: ModuleLColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              if (boostPlans.isEmpty)
                ModuleLCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Brief Boost Availability',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Standalone Brief Boost SKUs are not published in the catalog yet. Priority brief placement is enabled through Brand membership tiers.',
                        style: TextStyle(
                          fontSize: 12.6,
                          color: ModuleLColors.textSecondary,
                          height: 1.45,
                        ),
                      ),
                      const SizedBox(height: 14),
                      ModuleLPrimaryButton(
                        label: 'Explore Brand Plans →',
                        onPressed: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const BrandPlansScreen(),
                          ),
                        ),
                      ),
                    ],
                  ),
                )
              else ...[
                for (final bp in boostPlans) ...[
                  Builder(
                    builder: (context) {
                      final ver = bp.versions.isNotEmpty
                          ? bp.versions.first
                          : null;
                      final sel = selectedBoost?.id == bp.id;
                      return ModuleLCard(
                        onTap: () => setState(() => _selectedPlanId = bp.id),
                        borderColor: sel
                            ? ModuleLColors.ink
                            : ModuleLColors.border,
                        borderWidth: sel ? 1.8 : 1.0,
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    bp.name,
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  if (ver != null)
                                    Text(
                                      '${ver.durationDays} days featured brief slot',
                                      style: const TextStyle(
                                        fontSize: 11.8,
                                        color: ModuleLColors.textSecondary,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            if (ver != null)
                              Text(
                                ModuleLMoney.formatPaise(
                                  ver.pricePaise,
                                  currency: ver.currency,
                                ),
                                style: const TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w900,
                                  fontFeatures: ModuleLMoney.tabular,
                                ),
                              ),
                          ],
                        ),
                      );
                    },
                  ),
                  const SizedBox(height: 10),
                ],
                if (selectedBoost != null &&
                    selectedBoost.versions.isNotEmpty)
                  ModuleLPrimaryButton(
                    label:
                        'Continue · ${ModuleLMoney.formatPaise(selectedBoost.versions.first.pricePaise, currency: selectedBoost.versions.first.currency)}',
                    onPressed: () {
                      final chosen = selectedBoost!;
                      final ver = chosen.versions.first;
                      ConfirmBoostDialog.show(
                        context,
                        title: 'Confirm ${chosen.name}',
                        description:
                            'Activate ${ver.durationDays} days of Featured Brief placement for ${ModuleLMoney.formatPaise(ver.pricePaise, currency: ver.currency)}.',
                        priceLabel: ModuleLMoney.formatPaise(
                          ver.pricePaise,
                          currency: ver.currency,
                        ),
                        onConfirm: () {
                          ref
                              .read(checkoutControllerProvider.notifier)
                              .selectPlan(chosen);
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => const CheckoutScreen(),
                            ),
                          );
                        },
                      );
                    },
                  ),
              ],
            ],
          );
        },
      ),
    );
  }
}
