import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/payout_repository.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_theme.dart';
import 'payout_accounts_screen.dart';

/// Rail validation helper matching Indian banking rails + backend payout limits.
String? validatePayoutRailAmount({
  required PayoutAccountModel account,
  required PayoutMode mode,
  required int amountPaise,
  required PayoutWalletSummaryModel summary,
}) {
  if (amountPaise <= 0) return null;
  if (amountPaise < summary.minPayoutPaise) {
    return 'Minimum withdrawal is ${ModuleLMoney.formatPaise(summary.minPayoutPaise, currency: summary.currency)}.';
  }
  if (amountPaise > summary.withdrawablePaise) {
    return 'Amount exceeds withdrawable balance.';
  }
  if (amountPaise > summary.maxSinglePayoutPaise) {
    return 'Exceeds single withdrawal limit of ${ModuleLMoney.formatPaise(summary.maxSinglePayoutPaise, currency: summary.currency)}.';
  }
  if (account.accountType == PayoutAccountType.upi) {
    if (mode != PayoutMode.upi) {
      return 'UPI accounts support UPI mode only.';
    }
    final upiMax = summary.upiMaxPaise ?? 10000000; // ₹1,00,000
    if (amountPaise > upiMax) {
      return 'UPI withdrawals are capped at ${ModuleLMoney.formatPaise(upiMax, currency: summary.currency)}. Switch to a Bank account (IMPS/NEFT/RTGS) for larger amounts.';
    }
  } else {
    if (mode == PayoutMode.upi) {
      return 'Bank accounts require IMPS, NEFT, or RTGS mode.';
    }
    const impsMaxPaise = 50000000; // ₹5,00,000
    if (mode == PayoutMode.imps && amountPaise > impsMaxPaise) {
      return 'IMPS transfers are limited to ₹5,00,000. Select NEFT or RTGS for higher amounts.';
    }
    final rtgsMin = summary.rtgsMinPaise ?? 20000000; // ₹2,00,000
    if (mode == PayoutMode.rtgs && amountPaise < rtgsMin) {
      return 'RTGS requires a minimum of ${ModuleLMoney.formatPaise(rtgsMin, currency: summary.currency)}. Use IMPS or NEFT below ₹2,00,000.';
    }
  }
  return null;
}

/// L10 (Creator): Withdraw Funds with live min/max limits, auto UPI/IMPS/NEFT/RTGS mode,
/// TDS/fee breakdown, and Dual-Approval notice backed by `/api/v1/payouts/request`.
class WithdrawFundsScreen extends ConsumerStatefulWidget {
  const WithdrawFundsScreen({super.key});

  @override
  ConsumerState<WithdrawFundsScreen> createState() =>
      _WithdrawFundsScreenState();
}

class _WithdrawFundsScreenState extends ConsumerState<WithdrawFundsScreen> {
  final _amountCtrl = TextEditingController();
  String? _selectedAccountId;
  PayoutMode? _selectedMode;
  String? _pendingIdempotencyKey;
  bool _submitting = false;
  String? _submitError;
  PayoutRequestModel? _createdPayout;

  @override
  void dispose() {
    _amountCtrl.dispose();
    super.dispose();
  }

  String _ensureIdempotencyKey() {
    return _pendingIdempotencyKey ??= PayoutRepositoryImpl.createIdempotencyKey();
  }

  void _resetIdempotencyKey() {
    _pendingIdempotencyKey = null;
  }

  int get _enteredPaise {
    final raw = double.tryParse(_amountCtrl.text.trim()) ?? 0;
    if (raw <= 0) return 0;
    return (raw * 100).round();
  }

  PayoutMode _recommendedMode(
    PayoutAccountModel account,
    int amountPaise,
    PayoutWalletSummaryModel summary,
  ) {
    if (account.accountType == PayoutAccountType.upi) {
      return PayoutMode.upi;
    }
    final rtgsMin = summary.rtgsMinPaise ?? 20000000;
    if (amountPaise >= rtgsMin) return PayoutMode.rtgs;
    return PayoutMode.imps;
  }

  Future<void> _submit(
    PayoutWalletSummaryModel summary,
    PayoutAccountModel account,
    PayoutMode mode,
  ) async {
    if (_submitting) return;
    final paise = _enteredPaise;
    final validationError = validatePayoutRailAmount(
      account: account,
      mode: mode,
      amountPaise: paise,
      summary: summary,
    );
    if (paise <= 0 || validationError != null) {
      return;
    }

    final key = _ensureIdempotencyKey();

    setState(() {
      _submitting = true;
      _submitError = null;
    });

    try {
      final created = await ref
          .read(payoutActionsProvider)
          .requestPayout(
            payoutAccountId: account.id,
            mode: mode,
            amountPaise: paise,
            idempotencyKey: key,
          );
      if (!mounted) return;
      setState(() {
        _createdPayout = created;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitError = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(membershipRoleProvider);
    if (role == MembershipRole.brand) {
      return Scaffold(
        backgroundColor: ModuleLColors.canvas,
        appBar: AppBar(
          backgroundColor: ModuleLColors.canvas,
          title: const Text('Withdraw Funds'),
        ),
        body: const ModuleLEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Creator Workspace Only',
          subtitle: 'Creator withdrawals are not available on Brand accounts.',
        ),
      );
    }

    final walletAsync = ref.watch(payoutBalanceProvider);
    final accountsAsync = ref.watch(payoutAccountsProvider);

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Withdraw Funds',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: walletAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load wallet limits',
          message: err.toString(),
          onRetry: () => ref.invalidate(payoutBalanceProvider),
        ),
        data: (summary) {
          final accounts = accountsAsync.valueOrNull ?? const [];
          final verified = accounts
              .where(
                (a) =>
                    a.verificationStatus == PayoutVerificationStatus.verified,
              )
              .toList();

          if (verified.isEmpty) {
            return ModuleLEmptyState(
              icon: Icons.account_balance_outlined,
              title: 'No KYC-verified payout account',
              subtitle:
                  'Add and verify a Bank Account or UPI ID before requesting a withdrawal.',
              actionLabel: 'Manage Payout Accounts (L09)',
              onAction: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => const PayoutAccountsScreen(),
                ),
              ),
            );
          }

          final selectedAccount = verified.firstWhere(
            (a) => a.id == _selectedAccountId,
            orElse: () => verified.firstWhere(
              (a) => a.isPrimary,
              orElse: () => verified.first,
            ),
          );

          final paise = _enteredPaise;
          final autoMode = _recommendedMode(selectedAccount, paise, summary);
          final mode = _selectedMode != null &&
                  (_selectedMode == PayoutMode.upi) ==
                      (selectedAccount.accountType == PayoutAccountType.upi)
              ? _selectedMode!
              : autoMode;

          final railValidationError = validatePayoutRailAmount(
            account: selectedAccount,
            mode: mode,
            amountPaise: paise,
            summary: summary,
          );
          final dualThreshold = summary.dualApprovalThresholdPaise;
          final showsDualApprovalBanner =
              dualThreshold != null && paise >= dualThreshold;

          final tdsBps = summary.tdsBps ?? 0;
          final estimatedTdsPaise = tdsBps > 0 ? ((paise * tdsBps) ~/ 10000) : 0;
          final estimatedNetPaise = (paise - estimatedTdsPaise).clamp(0, paise);

          final isValid =
              paise > 0 &&
              railValidationError == null &&
              !summary.isOfflineCache;

          if (_createdPayout != null) {
            final p = _createdPayout!;
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                ModuleLCard(
                  color: ModuleLColors.successBg,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const ModuleLStatusPill(
                        label: 'Submitted for admin approval',
                        tone: ModuleLPillTone.success,
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'Request #${p.id}',
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Status: ${p.status.displayLabel} · Mode: ${p.mode.displayLabel} · Requested: ${ModuleLMoney.formatPaise(p.grossAmountPaise, currency: p.currency, showDecimals: true)}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: ModuleLColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                FeeBreakdownCard(
                  title: 'Recorded Payout Summary',
                  rows: [
                    FeeBreakdownRow(
                      label: 'Gross Withdrawal',
                      value: ModuleLMoney.formatPaise(
                        p.grossAmountPaise,
                        currency: p.currency,
                        showDecimals: true,
                      ),
                    ),
                    FeeBreakdownRow(
                      label: 'Payout Fee',
                      value:
                          '-${ModuleLMoney.formatPaise(p.payoutFeePaise, currency: p.currency, showDecimals: true)}',
                    ),
                    FeeBreakdownRow(
                      label: 'Withholding TDS',
                      value:
                          '-${ModuleLMoney.formatPaise(p.tdsPaise, currency: p.currency, showDecimals: true)}',
                    ),
                    FeeBreakdownRow(
                      label: 'Net Credit to Bank / UPI',
                      value: ModuleLMoney.formatPaise(
                        p.netAmountPaise,
                        currency: p.currency,
                        showDecimals: true,
                      ),
                      isEmphasized: true,
                      valueColor: ModuleLColors.success,
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                ModuleLPrimaryButton(
                  label: 'Back to Wallet',
                  onPressed: () => Navigator.pop(context),
                ),
                const SizedBox(height: 8),
                ModuleLSecondaryButton(
                  label: 'Start New Withdrawal',
                  onPressed: () {
                    _resetIdempotencyKey();
                    _amountCtrl.clear();
                    setState(() {
                      _createdPayout = null;
                      _submitError = null;
                    });
                  },
                ),
              ],
            );
          }

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              if (summary.isOfflineCache) const ModuleLOfflineBanner(),
              ModuleLCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Expanded(
                          child: Text(
                            'Destination (KYC Verified)',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        ModuleLStatusPill(
                          label: mode.displayLabel,
                          tone: ModuleLPillTone.info,
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue: selectedAccount.id,
                      decoration: InputDecoration(
                        isDense: true,
                        filled: true,
                        fillColor: ModuleLColors.canvas,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      items: [
                        for (final a in verified)
                          DropdownMenuItem(
                            value: a.id,
                            child: Text(
                              '${a.displayTitle} (${a.accountHolderName})',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (val) => setState(() {
                        _selectedAccountId = val;
                        _selectedMode = null;
                        _resetIdempotencyKey();
                      }),
                    ),
                    if (selectedAccount.accountType ==
                        PayoutAccountType.bankAccount) ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        children: [
                          for (final m in const [
                            PayoutMode.imps,
                            PayoutMode.neft,
                            PayoutMode.rtgs,
                          ])
                            ChoiceChip(
                              label: Text(m.displayLabel),
                              selected: mode == m,
                              onSelected: (_) => setState(() {
                                _selectedMode = m;
                                _resetIdempotencyKey();
                              }),
                            ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 12),
              ModuleLCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Available: ${ModuleLMoney.formatPaise(summary.withdrawablePaise, currency: summary.currency, showDecimals: true)}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                              fontFeatures: ModuleLMoney.tabular,
                            ),
                          ),
                        ),
                        ActionChip(
                          label: const Text(
                            'Max',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                          backgroundColor: ModuleLColors.primary,
                          onPressed: () {
                            final maxPaise = summary.withdrawablePaise <
                                    summary.maxSinglePayoutPaise
                                ? summary.withdrawablePaise
                                : summary.maxSinglePayoutPaise;
                            _amountCtrl.text = (maxPaise / 100).toStringAsFixed(
                              maxPaise % 100 == 0 ? 0 : 2,
                            );
                            _resetIdempotencyKey();
                            setState(() {});
                          },
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _amountCtrl,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')),
                      ],
                      onChanged: (_) {
                        _resetIdempotencyKey();
                        setState(() {});
                      },
                      decoration: InputDecoration(
                        prefixText: '₹ ',
                        hintText:
                            'Min ${ModuleLMoney.formatPaise(summary.minPayoutPaise, currency: summary.currency)}',
                        filled: true,
                        fillColor: ModuleLColors.canvas,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Min withdrawal: ${ModuleLMoney.formatPaise(summary.minPayoutPaise, currency: summary.currency)} · Max single: ${ModuleLMoney.formatPaise(summary.maxSinglePayoutPaise, currency: summary.currency)}',
                      style: const TextStyle(
                        fontSize: 11.2,
                        color: ModuleLColors.textMuted,
                        fontFeatures: ModuleLMoney.tabular,
                      ),
                    ),
                    if (railValidationError != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Text(
                          railValidationError,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: ModuleLColors.error,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              if (showsDualApprovalBanner) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: ModuleLColors.warningBg,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: ModuleLColors.warning.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Text(
                    'Dual-Approval Required: Withdrawals >= ${ModuleLMoney.formatPaise(dualThreshold, currency: summary.currency)} require 2-step Finance admin review before dispatch.',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: ModuleLColors.warning,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              FeeBreakdownCard(
                title: 'Withdrawal Estimate',
                rows: [
                  FeeBreakdownRow(
                    label: 'Requested Gross Amount',
                    value: ModuleLMoney.formatPaise(
                      paise,
                      currency: summary.currency,
                      showDecimals: true,
                    ),
                  ),
                  if (summary.tdsBps != null)
                    FeeBreakdownRow(
                      label:
                          'Estimated TDS (${ModuleLMoney.formatBpsAsPercent(summary.tdsBps!)})',
                      value:
                          '-${ModuleLMoney.formatPaise(estimatedTdsPaise, currency: summary.currency, showDecimals: true)}',
                    ),
                  FeeBreakdownRow(
                    label: summary.tdsBps != null
                        ? 'Estimated Net Payout'
                        : 'Final Net (after server fee & TDS check)',
                    value: ModuleLMoney.formatPaise(
                      estimatedNetPaise,
                      currency: summary.currency,
                      showDecimals: true,
                    ),
                    isEmphasized: true,
                    valueColor: ModuleLColors.success,
                  ),
                ],
                footerNote:
                    'Exact payout fees, withholding TDS, and dual-approval queue checks are calculated authoritatively on submission.',
              ),
              if (_submitError != null) ...[
                const SizedBox(height: 10),
                Text(
                  _submitError!,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: ModuleLColors.error,
                  ),
                ),
              ],
              const SizedBox(height: 16),
              ModuleLPrimaryButton(
                label: 'Request Withdrawal',
                isLoading: _submitting,
                onPressed: isValid && !_submitting
                    ? () => _submit(summary, selectedAccount, mode)
                    : null,
              ),
            ],
          );
        },
      ),
    );
  }
}
