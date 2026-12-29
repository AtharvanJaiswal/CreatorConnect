import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_theme.dart';

/// L07: Refund Request & 4-Step Progress Tracker screen (`DLG-85` flow).
class RefundRequestScreen extends ConsumerStatefulWidget {
  final String title;
  final int amountPaise;
  final String currency;
  final String paymentRef;
  final String? paymentIntentId;
  final bool isRefunded;

  const RefundRequestScreen({
    super.key,
    required this.title,
    required this.amountPaise,
    this.currency = 'INR',
    required this.paymentRef,
    this.paymentIntentId,
    this.isRefunded = false,
  });

  @override
  ConsumerState<RefundRequestScreen> createState() =>
      _RefundRequestScreenState();
}

class _RefundRequestScreenState extends ConsumerState<RefundRequestScreen> {
  static const List<String> _reasons = [
    'Charged by mistake / duplicate payment',
    'Features did not work as expected',
    'Forgot to cancel before renewal',
    'Other reason',
  ];

  int _selectedReason = 0;
  final _noteCtrl = TextEditingController();
  bool _submitting = false;
  bool _submitted = false;
  String? _error;

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitEscrowRefund() async {
    if (_submitting || widget.paymentIntentId == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    final fullReason = _noteCtrl.text.trim().isEmpty
        ? _reasons[_selectedReason]
        : '${_reasons[_selectedReason]} — ${_noteCtrl.text.trim()}';
    try {
      await ref
          .read(membershipRepositoryProvider)
          .createEscrowRefund(
            paymentIntentId: widget.paymentIntentId!,
            amountPaise: widget.amountPaise,
            reason: fullReason,
          );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitted = true;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final step = widget.isRefunded ? 4 : (_submitted ? 2 : 1);
    final hasEscrowIntent = widget.paymentIntentId != null;

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Refund Request',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ModuleLCard(
            color: const Color(0xFFFFFCF3),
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
                            widget.title,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            widget.paymentRef,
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
                            widget.amountPaise,
                            currency: widget.currency,
                            showDecimals: true,
                          ),
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w900,
                            fontFeatures: ModuleLMoney.tabular,
                          ),
                        ),
                        const SizedBox(height: 4),
                        ModuleLStatusPill(
                          label: widget.isRefunded
                              ? 'Credited'
                              : (hasEscrowIntent
                                    ? 'Eligible'
                                    : 'Support Review'),
                          tone: widget.isRefunded
                              ? ModuleLPillTone.success
                              : ModuleLPillTone.warning,
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                RefundStepper(currentStep: step),
              ],
            ),
          ),
          const SizedBox(height: 14),
          ModuleLCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Reason for refund',
                  style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                for (var i = 0; i < _reasons.length; i++)
                  InkWell(
                    onTap: () => setState(() => _selectedReason = i),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(
                        children: [
                          Icon(
                            _selectedReason == i
                                ? Icons.radio_button_checked_rounded
                                : Icons.radio_button_off_rounded,
                            size: 18,
                            color: _selectedReason == i
                                ? ModuleLColors.ink
                                : ModuleLColors.textMuted,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _reasons[i],
                              style: const TextStyle(
                                fontSize: 12.8,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 10),
                TextField(
                  controller: _noteCtrl,
                  maxLines: 3,
                  decoration: InputDecoration(
                    hintText: 'Add helpful context for Finance review...',
                    filled: true,
                    fillColor: ModuleLColors.canvas,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    _error!,
                    style: const TextStyle(
                      fontSize: 12,
                      color: ModuleLColors.error,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: ModuleLColors.warningBg,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Text(
              hasEscrowIntent
                  ? 'Approved refunds return to your original payment method in 5–7 business days (dual-approval enforced for protected refunds).'
                  : 'Subscription refund requests are reviewed by Finance Support so Razorpay webhook reconciliation & entitlements stay accurate.',
              style: const TextStyle(
                fontSize: 11.8,
                fontWeight: FontWeight.w600,
                color: ModuleLColors.warning,
                height: 1.4,
              ),
            ),
          ),
          const SizedBox(height: 16),
          if (hasEscrowIntent)
            ModuleLPrimaryButton(
              label: _submitted
                  ? 'Submitted for Finance Review'
                  : 'Submit Refund Request',
              isLoading: _submitting,
              onPressed: (_submitting || _submitted || widget.isRefunded)
                  ? null
                  : _submitEscrowRefund,
            )
          else
            ModuleLPrimaryButton(
              label: 'Open Support & Billing Inquiry',
              icon: Icons.support_agent_rounded,
              onPressed: () =>
                  Navigator.pushNamed(context, '/settings/support'),
            ),
        ],
      ),
    );
  }
}
