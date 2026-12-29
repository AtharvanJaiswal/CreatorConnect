import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../escrow/presentation/screens/escrow_quote_screen.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_theme.dart';
import 'payout_accounts_screen.dart';
import 'withdraw_funds_screen.dart';

/// L08 (Creator): Earnings Wallet backed by `/api/v1/payouts/summary`, `/api/v1/payout-accounts`, and `/api/v1/payouts/me`.
class CreatorWalletScreen extends ConsumerWidget {
  const CreatorWalletScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(membershipRoleProvider);
    if (role == MembershipRole.brand) {
      return Scaffold(
        backgroundColor: ModuleLColors.canvas,
        appBar: AppBar(
          backgroundColor: ModuleLColors.canvas,
          title: const Text('Creator Wallet'),
        ),
        body: const ModuleLEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Creator Workspace Only',
          subtitle:
              'Creator Earnings Wallet and Bank/UPI payouts are only available to Creator, Professional, and Podcaster accounts.',
        ),
      );
    }

    final walletAsync = ref.watch(payoutBalanceProvider);
    final accountsAsync = ref.watch(payoutAccountsProvider);
    final historyAsync = ref.watch(payoutHistoryProvider);

    final accounts = accountsAsync.valueOrNull ?? const [];
    final hasVerified = accounts.any(
      (a) => a.verificationStatus == PayoutVerificationStatus.verified,
    );

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Earnings & Wallet',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
            ),
            Text(
              walletAsync.valueOrNull != null
                  ? (walletAsync.valueOrNull!.escrowHoldDays > 0
                        ? 'Escrow hold: ${walletAsync.valueOrNull!.escrowHoldDays} day(s)'
                        : 'Instant withdrawal after release')
                  : 'Creator payouts & escrow ledger',
              style: const TextStyle(
                fontSize: 11.8,
                color: ModuleLColors.textSecondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        actions: [
          if (accountsAsync.hasValue)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Center(
                child: ModuleLStatusPill(
                  label: hasVerified ? 'KYC OK' : 'Add KYC',
                  tone: hasVerified
                      ? ModuleLPillTone.success
                      : ModuleLPillTone.warning,
                ),
              ),
            ),
        ],
      ),
      body: walletAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load Creator Wallet',
          message: err.toString(),
          onRetry: () {
            ref.invalidate(payoutBalanceProvider);
            ref.invalidate(payoutAccountsProvider);
            ref.invalidate(payoutHistoryProvider);
          },
        ),
        data: (summary) {
          final history = historyAsync.valueOrNull ?? const [];
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(payoutBalanceProvider);
              ref.invalidate(payoutAccountsProvider);
              ref.invalidate(payoutHistoryProvider);
              await ref.read(payoutBalanceProvider.future);
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                if (summary.isOfflineCache) const ModuleLOfflineBanner(),
                ModuleLCard(
                  color: ModuleLColors.ink,
                  borderColor: ModuleLColors.ink,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'WITHDRAWABLE BALANCE',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFFBDB4A9),
                          letterSpacing: 0.9,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        ModuleLMoney.formatPaise(
                          summary.withdrawablePaise,
                          currency: summary.currency,
                          showDecimals: true,
                        ),
                        style: const TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.w900,
                          color: ModuleLColors.primary,
                          fontFeatures: ModuleLMoney.tabular,
                        ),
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: _miniStat(
                              'In Cooling Period',
                              ModuleLMoney.formatPaise(
                                summary.inCoolingPeriodPaise,
                                currency: summary.currency,
                              ),
                              summary.escrowHoldDays > 0
                                  ? '${summary.escrowHoldDays}d hold'
                                  : 'No hold',
                            ),
                          ),
                          Expanded(
                            child: _miniStat(
                              'Processing',
                              ModuleLMoney.formatPaise(
                                summary.pendingOrProcessingPayoutsPaise,
                                currency: summary.currency,
                              ),
                              'In review / queue',
                            ),
                          ),
                          Expanded(
                            child: _miniStat(
                              'Total Withdrawn',
                              ModuleLMoney.formatPaise(
                                summary.settledPayoutsPaise,
                                currency: summary.currency,
                              ),
                              'Settled to bank',
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                ModuleLCard(
                  color: const Color(0xFFFFFCF3),
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const EscrowQuoteScreen(),
                      ),
                    );
                  },
                  child: const Row(
                    children: [
                      Icon(
                        Icons.calculate_outlined,
                        color: ModuleLColors.ink,
                        size: 20,
                      ),
                      SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Commission & GST Calculator',
                              style: TextStyle(
                                fontSize: 13.2,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Text(
                              'Preview exact net receivable & plan discount before pitching',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: ModuleLColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(Icons.chevron_right_rounded),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                const Text(
                  'Recent Withdrawal Requests',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                if (historyAsync.isLoading)
                  const LinearProgressIndicator(minHeight: 3)
                else if (history.isEmpty)
                  ModuleLCard(
                    child: Text(
                      'No withdrawals requested yet. Min withdrawal: ${ModuleLMoney.formatPaise(summary.minPayoutPaise, currency: summary.currency)}.',
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: ModuleLColors.textSecondary,
                      ),
                    ),
                  )
                else
                  for (final req in history) ...[
                    _PayoutHistoryTile(request: req),
                    const SizedBox(height: 10),
                  ],
              ],
            ),
          );
        },
      ),
      bottomNavigationBar: walletAsync.maybeWhen(
        data: (summary) => SafeArea(
          top: false,
          child: Container(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
            decoration: const BoxDecoration(
              color: ModuleLColors.surface,
              border: Border(top: BorderSide(color: ModuleLColors.border)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                ModuleLPrimaryButton(
                  label: 'Withdraw Funds (L10)',
                  onPressed: summary.isOfflineCache
                      ? null
                      : () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const WithdrawFundsScreen(),
                          ),
                        ),
                ),
                const SizedBox(height: 8),
                ModuleLSecondaryButton(
                  label: 'Manage Bank / UPI Accounts (L09)',
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const PayoutAccountsScreen(),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        orElse: () => null,
      ),
    );
  }

  Widget _miniStat(String label, String value, String sub) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 10, color: Color(0xFFA89F95)),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            fontSize: 13.5,
            fontWeight: FontWeight.w800,
            color: Colors.white,
            fontFeatures: ModuleLMoney.tabular,
          ),
        ),
        Text(
          sub,
          style: const TextStyle(fontSize: 10, color: Color(0xFFCFC6BC)),
        ),
      ],
    );
  }
}

class _PayoutHistoryTile extends StatelessWidget {
  final PayoutRequestModel request;

  const _PayoutHistoryTile({required this.request});

  ModuleLPillTone _toneForStatus(PayoutStatus status) {
    switch (status) {
      case PayoutStatus.processed:
        return ModuleLPillTone.success;
      case PayoutStatus.approvedStage1:
      case PayoutStatus.approvedStage2:
      case PayoutStatus.queued:
      case PayoutStatus.processing:
        return ModuleLPillTone.info;
      case PayoutStatus.failed:
      case PayoutStatus.reversed:
        return ModuleLPillTone.error;
      case PayoutStatus.cancelled:
        return ModuleLPillTone.muted;
      case PayoutStatus.pendingReview:
        return ModuleLPillTone.warning;
    }
  }

  @override
  Widget build(BuildContext context) {
    final tone = _toneForStatus(request.status);
    final isReversedOrFailed =
        request.status == PayoutStatus.failed ||
        request.status == PayoutStatus.reversed;

    return ModuleLCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${request.mode.displayLabel} Withdrawal',
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${request.requestedAt.toLocal().day}/${request.requestedAt.toLocal().month}/${request.requestedAt.toLocal().year}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: ModuleLColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    ModuleLMoney.formatPaise(
                      request.netAmountPaise,
                      currency: request.currency,
                      showDecimals: true,
                    ),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                      fontFeatures: ModuleLMoney.tabular,
                    ),
                  ),
                  const SizedBox(height: 4),
                  ModuleLStatusPill(
                    label: request.status.displayLabel,
                    tone: tone,
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Gross: ${ModuleLMoney.formatPaise(request.grossAmountPaise, currency: request.currency)} · Fee: ${ModuleLMoney.formatPaise(request.payoutFeePaise, currency: request.currency)} · TDS: ${ModuleLMoney.formatPaise(request.tdsPaise, currency: request.currency)}',
            style: const TextStyle(
              fontSize: 11.2,
              color: ModuleLColors.textMuted,
              fontFeatures: ModuleLMoney.tabular,
            ),
          ),
          if (request.utr != null && request.utr!.trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            InkWell(
              onTap: () {
                Clipboard.setData(ClipboardData(text: request.utr!));
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('UTR copied: ${request.utr}')),
                );
              },
              borderRadius: BorderRadius.circular(10),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: ModuleLColors.canvas,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: ModuleLColors.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'UTR: ${request.utr}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        fontFeatures: ModuleLMoney.tabular,
                      ),
                    ),
                    const SizedBox(width: 6),
                    const Icon(
                      Icons.copy_rounded,
                      size: 13,
                      color: ModuleLColors.textSecondary,
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (request.rejectionReason != null ||
              request.failureReason != null ||
              isReversedOrFailed) ...[
            const SizedBox(height: 6),
            Text(
              [
                if (request.rejectionReason != null) request.rejectionReason!,
                if (request.failureReason != null) request.failureReason!,
                if (isReversedOrFailed)
                  'Balance has been restored to your withdrawable wallet.',
              ].join(' '),
              style: const TextStyle(
                fontSize: 11.5,
                color: ModuleLColors.error,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
