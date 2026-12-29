import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_theme.dart';

/// L09 (Creator): Masked Bank & UPI KYC Payout Destinations (`/api/v1/payout-accounts`).
class PayoutAccountsScreen extends ConsumerStatefulWidget {
  const PayoutAccountsScreen({super.key});

  @override
  ConsumerState<PayoutAccountsScreen> createState() =>
      _PayoutAccountsScreenState();
}

class _PayoutAccountsScreenState extends ConsumerState<PayoutAccountsScreen> {
  PayoutAccountType _type = PayoutAccountType.bankAccount;
  final _holderCtrl = TextEditingController();
  final _accountCtrl = TextEditingController();
  final _confirmAccountCtrl = TextEditingController();
  final _ifscCtrl = TextEditingController();
  final _bankNameCtrl = TextEditingController();
  final _upiCtrl = TextEditingController();
  final _panCtrl = TextEditingController();

  bool _saving = false;
  String? _settingDefaultId;
  String? _formError;

  @override
  void dispose() {
    _holderCtrl.dispose();
    _accountCtrl.dispose();
    _confirmAccountCtrl.dispose();
    _ifscCtrl.dispose();
    _bankNameCtrl.dispose();
    _upiCtrl.dispose();
    _panCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveAccount() async {
    if (_saving) return;
    final holder = _holderCtrl.text.trim();
    if (holder.length < 2) {
      setState(() => _formError = 'Enter legal account holder name (KYC).');
      return;
    }

    final pan = _panCtrl.text.trim().toUpperCase();
    if (pan.isNotEmpty && !RegExp(r'^[A-Z]{5}[0-9]{4}[A-Z]{1}$').hasMatch(pan)) {
      setState(() => _formError = 'PAN must follow 10-character format (e.g. ABCDE1234F).');
      return;
    }

    String? acctNum;
    String? ifsc;
    String? vpa;

    if (_type == PayoutAccountType.bankAccount) {
      acctNum = _accountCtrl.text.trim();
      final confirm = _confirmAccountCtrl.text.trim();
      ifsc = _ifscCtrl.text.trim().toUpperCase();
      if (!RegExp(r'^[0-9]{6,32}$').hasMatch(acctNum)) {
        setState(() => _formError = 'Enter a valid numeric account number (6–32 digits).');
        return;
      }
      if (acctNum != confirm) {
        setState(() => _formError = 'Account numbers do not match.');
        return;
      }
      if (!RegExp(r'^[A-Z]{4}0[A-Z0-9]{6}$').hasMatch(ifsc)) {
        setState(() => _formError = 'Enter a valid 11-character IFSC (e.g. HDFC0001234).');
        return;
      }
    } else {
      vpa = _upiCtrl.text.trim();
      if (!RegExp(r'^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9.\-_]{2,64}$').hasMatch(vpa)) {
        setState(() => _formError = 'Enter a valid UPI VPA (e.g. creator@okaxis).');
        return;
      }
    }

    setState(() {
      _saving = true;
      _formError = null;
    });

    try {
      await ref
          .read(payoutActionsProvider)
          .createAccount(
            accountType: _type,
            accountHolderName: holder,
            accountNumber: acctNum,
            ifscCode: ifsc,
            bankName: _bankNameCtrl.text.trim().isEmpty
                ? null
                : _bankNameCtrl.text.trim(),
            vpa: vpa,
            panNumber: pan.isEmpty ? null : pan,
            setAsPrimary: true,
          );
      _holderCtrl.clear();
      _accountCtrl.clear();
      _confirmAccountCtrl.clear();
      _ifscCtrl.clear();
      _bankNameCtrl.clear();
      _upiCtrl.clear();
      _panCtrl.clear();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Payout destination saved and queued for KYC review.'),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _formError = e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteAccount(PayoutAccountModel account) async {
    try {
      await ref.read(payoutActionsProvider).deleteAccount(account.id);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  Future<void> _setDefaultAccount(PayoutAccountModel account) async {
    if (_settingDefaultId != null) return;
    setState(() => _settingDefaultId = account.id);
    try {
      await ref.read(payoutActionsProvider).setDefaultAccount(account.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${account.displayTitle} set as primary payout account.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _settingDefaultId = null);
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
          title: const Text('Payout Accounts'),
        ),
        body: const ModuleLEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Creator Workspace Only',
          subtitle: 'Payout destination management is reserved for Creators.',
        ),
      );
    }

    final accountsAsync = ref.watch(payoutAccountsProvider);

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Payout Accounts',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: accountsAsync.when(
        loading: () => const ModuleLSkeletonList(count: 3),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load payout accounts',
          message: err.toString(),
          onRetry: () => ref.invalidate(payoutAccountsProvider),
        ),
        data: (accounts) => RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(payoutAccountsProvider);
            await ref.read(payoutAccountsProvider.future);
          },
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              if (accounts.isEmpty)
                const ModuleLCard(
                  child: Text(
                    'No payout accounts saved yet. Add a verified Bank Account or UPI ID below to enable withdrawals.',
                    style: TextStyle(
                      fontSize: 12.6,
                      color: ModuleLColors.textSecondary,
                    ),
                  ),
                )
              else
                for (final acct in accounts) ...[
                  _PayoutAccountCard(
                    account: acct,
                    isSettingDefault: _settingDefaultId == acct.id,
                    onSetDefault: acct.isPrimary || !acct.isActive
                        ? null
                        : () => _setDefaultAccount(acct),
                    onDelete: () => _deleteAccount(acct),
                  ),
                  const SizedBox(height: 10),
                ],
            const SizedBox(height: 12),
            ModuleLCard(
              color: const Color(0xFFFFFCF3),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Add New Payout Destination',
                    style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 10),
                  SegmentedButton<PayoutAccountType>(
                    segments: const [
                      ButtonSegment(
                        value: PayoutAccountType.bankAccount,
                        label: Text('Bank Account'),
                      ),
                      ButtonSegment(
                        value: PayoutAccountType.upi,
                        label: Text('UPI VPA'),
                      ),
                    ],
                    selected: {_type},
                    onSelectionChanged: (sel) {
                      if (sel.isNotEmpty) {
                        setState(() {
                          _type = sel.first;
                          _formError = null;
                        });
                      }
                    },
                  ),
                  const SizedBox(height: 12),
                  _field(
                    _holderCtrl,
                    label: 'Legal Holder Name (matches KYC)',
                  ),
                  const SizedBox(height: 8),
                  if (_type == PayoutAccountType.bankAccount) ...[
                    _field(
                      _accountCtrl,
                      label: 'Account Number',
                      keyboardType: TextInputType.number,
                      obscure: true,
                    ),
                    const SizedBox(height: 8),
                    _field(
                      _confirmAccountCtrl,
                      label: 'Confirm Account Number',
                      keyboardType: TextInputType.number,
                    ),
                    const SizedBox(height: 8),
                    _field(
                      _ifscCtrl,
                      label: 'IFSC Code (e.g. HDFC0001234)',
                      caps: TextCapitalization.characters,
                    ),
                    const SizedBox(height: 8),
                    _field(_bankNameCtrl, label: 'Bank Name (optional)'),
                  ] else ...[
                    _field(
                      _upiCtrl,
                      label: 'UPI ID / VPA (e.g. name@okaxis)',
                    ),
                  ],
                  const SizedBox(height: 8),
                  _field(
                    _panCtrl,
                    label: 'PAN Number (optional · ABCDE1234F)',
                    caps: TextCapitalization.characters,
                  ),
                  if (_formError != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: ModuleLColors.errorBg,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _formError!,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: ModuleLColors.error,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  ModuleLPrimaryButton(
                    label: 'Save for KYC Verification',
                    isLoading: _saving,
                    onPressed: _saving ? null : _saveAccount,
                  ),
                ],
              ),
            ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _field(
    TextEditingController ctrl, {
    required String label,
    TextInputType? keyboardType,
    TextCapitalization caps = TextCapitalization.none,
    bool obscure = false,
  }) {
    return TextField(
      controller: ctrl,
      keyboardType: keyboardType,
      textCapitalization: caps,
      obscureText: obscure,
      decoration: InputDecoration(
        labelText: label,
        isDense: true,
        filled: true,
        fillColor: ModuleLColors.surface,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }
}

class _PayoutAccountCard extends StatelessWidget {
  final PayoutAccountModel account;
  final bool isSettingDefault;
  final VoidCallback? onSetDefault;
  final VoidCallback onDelete;

  const _PayoutAccountCard({
    required this.account,
    this.isSettingDefault = false,
    this.onSetDefault,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final tone = account.verificationStatus == PayoutVerificationStatus.verified
        ? ModuleLPillTone.success
        : (account.verificationStatus == PayoutVerificationStatus.rejected
              ? ModuleLPillTone.error
              : ModuleLPillTone.warning);

    return ModuleLCard(
      borderColor: account.isPrimary ? ModuleLColors.ink : ModuleLColors.border,
      borderWidth: account.isPrimary ? 1.6 : 1.0,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  account.displayTitle,
                  style: const TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              ModuleLStatusPill(
                label: account.verificationStatus.label,
                tone: tone,
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Holder: ${account.accountHolderName}'
            '${account.ifscCode != null ? ' · IFSC ${account.ifscCode}' : ''}'
            '${account.maskedPanNumber != null ? ' · PAN ${account.maskedPanNumber}' : ''}',
            style: const TextStyle(
              fontSize: 11.8,
              color: ModuleLColors.textSecondary,
            ),
          ),
          if (account.rejectionReason != null &&
              account.rejectionReason!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Rejected: ${account.rejectionReason}',
              style: const TextStyle(
                fontSize: 11.8,
                fontWeight: FontWeight.w700,
                color: ModuleLColors.error,
              ),
            ),
          ],
          const SizedBox(height: 8),
          Row(
            children: [
              if (account.isPrimary)
                const ModuleLStatusPill(
                  label: 'Primary',
                  tone: ModuleLPillTone.gold,
                )
              else if (account.isActive && onSetDefault != null)
                TextButton(
                  onPressed: isSettingDefault ? null : onSetDefault,
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: isSettingDefault
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text(
                          'Set Primary',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: ModuleLColors.ink,
                          ),
                        ),
                ),
              const Spacer(),
              TextButton.icon(
                onPressed: onDelete,
                icon: const Icon(
                  Icons.delete_outline_rounded,
                  size: 16,
                  color: ModuleLColors.error,
                ),
                label: const Text(
                  'Remove',
                  style: TextStyle(
                    fontSize: 11.8,
                    color: ModuleLColors.error,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
