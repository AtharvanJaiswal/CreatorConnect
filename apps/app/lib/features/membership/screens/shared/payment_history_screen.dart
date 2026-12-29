import 'dart:io';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../../models/membership_models.dart';
import '../../providers/membership_providers.dart';
import '../../widgets/module_l_components.dart';
import '../../widgets/module_l_theme.dart';
import 'refund_request_screen.dart';

/// L05: Payment History, Invoices & Refund Status Tracker.
class PaymentHistoryScreen extends ConsumerStatefulWidget {
  const PaymentHistoryScreen({super.key});

  @override
  ConsumerState<PaymentHistoryScreen> createState() =>
      _PaymentHistoryScreenState();
}

class _PaymentHistoryScreenState extends ConsumerState<PaymentHistoryScreen> {
  String _filter = 'all';

  Future<void> _exportReceipt(SubscriptionPaymentModel payment) async {
    final invoiceId = payment.invoiceNumber ?? payment.id;
    final receiptText = StringBuffer()
      ..writeln('CREATORCONNECT TAX RECEIPT / INVOICE')
      ..writeln('====================================')
      ..writeln('Invoice No: $invoiceId')
      ..writeln('Payment ID: ${payment.razorpayPaymentId ?? payment.id}')
      ..writeln('Order ID: ${payment.razorpayOrderId ?? '-'}')
      ..writeln('Status: ${payment.status}')
      ..writeln('Paid At: ${payment.paidAt ?? payment.createdAt}')
      ..writeln(
        'Gross: ${ModuleLMoney.formatPaise(payment.grossAmountPaise, currency: payment.currency, showDecimals: true)}',
      )
      ..writeln(
        'Discount: -${ModuleLMoney.formatPaise(payment.discountPaise, currency: payment.currency, showDecimals: true)}',
      )
      ..writeln(
        'Tax (GST): ${ModuleLMoney.formatPaise(payment.taxPaise, currency: payment.currency, showDecimals: true)}',
      )
      ..writeln(
        'Net Paid: ${ModuleLMoney.formatPaise(payment.netPaidPaise, currency: payment.currency, showDecimals: true)}',
      );

    if (kIsWeb) {
      await SharePlus.instance.share(
        ShareParams(
          text: receiptText.toString(),
          subject: 'CreatorConnect Receipt $invoiceId',
        ),
      );
      return;
    }

    try {
      final dir = await getTemporaryDirectory();
      final safeName = invoiceId.replaceAll(RegExp(r'[^A-Za-z0-9_-]'), '_');
      final file = File('${dir.path}/$safeName.txt');
      await file.writeAsString(receiptText.toString());
      final result = await OpenFilex.open(file.path);
      if (result.type != ResultType.done && mounted) {
        await SharePlus.instance.share(
          ShareParams(
            files: [XFile(file.path)],
            subject: 'CreatorConnect Receipt $invoiceId',
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not export invoice: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final subAsync = ref.watch(mySubscriptionProvider);
    final role = ref.watch(membershipRoleProvider);

    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Payment History',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: subAsync.when(
        loading: () => const ModuleLSkeletonList(count: 4),
        error: (err, _) => ModuleLErrorState(
          title: 'Couldn’t load billing history',
          message: err.toString(),
          onRetry: () => ref.invalidate(mySubscriptionProvider),
        ),
        data: (bundle) {
          final filtered = bundle.payments.where((p) {
            if (_filter == 'refund') return p.isRefunded;
            if (_filter == 'failed') return p.isFailed;
            if (_filter == 'paid') return p.isCaptured;
            return true;
          }).toList();

          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(mySubscriptionProvider);
              await ref.read(mySubscriptionProvider.future);
            },
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (bundle.isOfflineCache) const ModuleLOfflineBanner(),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _chip('all', 'All (${bundle.payments.length})'),
                    _chip('paid', 'Paid'),
                    _chip('refund', 'Refunded'),
                    _chip('failed', 'Failed'),
                  ],
                ),
                const SizedBox(height: 14),
                if (filtered.isEmpty)
                  ModuleLEmptyState(
                    icon: Icons.receipt_long_outlined,
                    title: 'No payments yet',
                    subtitle:
                        'Your verified ${role.displayLabel} invoices and refund records will appear here.',
                  )
                else
                  for (final payment in filtered) ...[
                    _PaymentInvoiceCard(
                      payment: payment,
                      onDownloadInvoice: () => _exportReceipt(payment),
                      onOpenRefund: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => RefundRequestScreen(
                              title:
                                  'Invoice ${payment.invoiceNumber ?? payment.id}',
                              amountPaise: payment.netPaidPaise,
                              currency: payment.currency,
                              paymentRef:
                                  payment.razorpayPaymentId ?? payment.id,
                              isRefunded: payment.isRefunded,
                            ),
                          ),
                        );
                      },
                    ),
                    const SizedBox(height: 10),
                  ],
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _chip(String key, String label) {
    final selected = _filter == key;
    return ChoiceChip(
      label: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: selected ? Colors.white : ModuleLColors.textSecondary,
        ),
      ),
      selected: selected,
      selectedColor: ModuleLColors.ink,
      backgroundColor: ModuleLColors.surface,
      side: BorderSide(
        color: selected ? ModuleLColors.ink : ModuleLColors.border,
      ),
      onSelected: (_) => setState(() => _filter = key),
    );
  }
}

class _PaymentInvoiceCard extends StatelessWidget {
  final SubscriptionPaymentModel payment;
  final VoidCallback onDownloadInvoice;
  final VoidCallback onOpenRefund;

  const _PaymentInvoiceCard({
    required this.payment,
    required this.onDownloadInvoice,
    required this.onOpenRefund,
  });

  @override
  Widget build(BuildContext context) {
    final tone = payment.isCaptured
        ? ModuleLPillTone.success
        : (payment.isRefunded
              ? ModuleLPillTone.warning
              : (payment.isFailed
                    ? ModuleLPillTone.error
                    : ModuleLPillTone.muted));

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
                      payment.invoiceNumber ?? 'Subscription Payment',
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${_formatDate(payment.paidAt ?? payment.createdAt)} · ${payment.razorpayPaymentId ?? payment.id}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: ModuleLColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    ModuleLMoney.formatPaise(
                      payment.netPaidPaise,
                      currency: payment.currency,
                      showDecimals: true,
                    ),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                      fontFeatures: ModuleLMoney.tabular,
                    ),
                  ),
                  const SizedBox(height: 4),
                  ModuleLStatusPill(label: payment.status, tone: tone),
                ],
              ),
            ],
          ),
          if (payment.isRefunded) ...[
            const SizedBox(height: 12),
            const RefundStepper(currentStep: 4),
          ],
          const SizedBox(height: 10),
          const Divider(height: 1, color: ModuleLColors.divider),
          const SizedBox(height: 8),
          Row(
            children: [
              TextButton.icon(
                onPressed: onDownloadInvoice,
                icon: const Icon(Icons.download_rounded, size: 16),
                label: const Text(
                  'Receipt / Share',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                ),
              ),
              const Spacer(),
              if (payment.isCaptured)
                TextButton(
                  onPressed: onOpenRefund,
                  child: const Text(
                    'Refund status / help →',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: ModuleLColors.textPrimary,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  String _formatDate(DateTime dt) {
    final l = dt.toLocal();
    return '${l.day}/${l.month}/${l.year}';
  }
}
