import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../membership/models/membership_models.dart';
import '../../../membership/providers/membership_providers.dart';
import '../../../membership/widgets/module_l_components.dart';
import '../../../membership/widgets/module_l_theme.dart';

/// Live Project Escrow Fee Quote card (`B08`) backed by `GET /api/v1/payments/quote?amountPaise=...`.
/// Displays Commission %, 18% GST on Fee, Payer Mode (`CREATOR_DEDUCTED` / `BRAND_ADDED` / `SPLIT`),
/// Brand Total Payable, and Creator Net Receivable.
class ProjectEscrowQuoteWidget extends ConsumerWidget {
  final int amountPaise;
  final String currency;
  final bool showBrandView;

  const ProjectEscrowQuoteWidget({
    super.key,
    required this.amountPaise,
    this.currency = 'INR',
    this.showBrandView = true,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (amountPaise < 100) {
      return const ModuleLCard(
        color: ModuleLColors.canvas,
        child: Text(
          'Enter at least ₹1 to fetch the live platform fee & GST quote.',
          style: TextStyle(
            fontSize: 12,
            color: ModuleLColors.textSecondary,
          ),
        ),
      );
    }

    final quoteAsync = ref.watch(paymentQuoteProvider(amountPaise));
    return quoteAsync.when(
      loading: () => const ModuleLCard(
        color: ModuleLColors.canvas,
        child: Row(
          children: [
            SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: ModuleLColors.ink,
              ),
            ),
            SizedBox(width: 10),
            Text(
              'Calculating live commission & GST quote...',
              style: TextStyle(
                fontSize: 12,
                color: ModuleLColors.textSecondary,
              ),
            ),
          ],
        ),
      ),
      error: (err, _) => ModuleLCard(
        color: ModuleLColors.errorBg,
        child: Row(
          children: [
            const Expanded(
              child: Text(
                'Could not fetch live escrow fee quote.',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: ModuleLColors.error,
                ),
              ),
            ),
            TextButton(
              onPressed: () => ref.invalidate(paymentQuoteProvider(amountPaise)),
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
      data: (quote) {
        final modeLabel = _payerModeLabel(quote.commissionPayerMode);
        final rows = <FeeBreakdownRow>[
          FeeBreakdownRow(
            label: 'Project Escrow Amount',
            value: ModuleLMoney.formatPaise(
              quote.projectAmountPaise,
              currency: quote.currency,
            ),
          ),
          FeeBreakdownRow(
            label:
                'Platform Commission (${ModuleLMoney.formatBpsAsPercent(quote.commissionBps)})',
            value: ModuleLMoney.formatPaise(
              quote.platformFeePaise,
              currency: quote.currency,
            ),
          ),
          FeeBreakdownRow(
            label:
                'GST on Fee (${ModuleLMoney.formatBpsAsPercent(quote.gstOnCommissionBps)})',
            value: ModuleLMoney.formatPaise(
              quote.gstOnFeePaise,
              currency: quote.currency,
            ),
          ),
          if (quote.appliedDiscountBps != null && quote.appliedDiscountBps! > 0)
            FeeBreakdownRow(
              label: 'Membership Commission Discount',
              value:
                  '-${ModuleLMoney.formatBpsAsPercent(quote.appliedDiscountBps!)}',
              valueColor: ModuleLColors.success,
            ),
          FeeBreakdownRow(
            label: 'Brand Total Payable',
            value: ModuleLMoney.formatPaise(
              quote.brandTotalPayablePaise,
              currency: quote.currency,
            ),
            isEmphasized: showBrandView,
          ),
          FeeBreakdownRow(
            label: 'Creator Net Receivable',
            value: ModuleLMoney.formatPaise(
              quote.creatorNetReceivablePaise,
              currency: quote.currency,
            ),
            isEmphasized: !showBrandView,
            valueColor: ModuleLColors.success,
          ),
        ];

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                ModuleLStatusPill(
                  label: 'Mode: $modeLabel',
                  tone: ModuleLPillTone.info,
                ),
                ModuleLStatusPill(
                  label:
                      'Fee + GST: ${ModuleLMoney.formatPaise(quote.totalFeeWithGstPaise, currency: quote.currency)}',
                  tone: ModuleLPillTone.muted,
                ),
              ],
            ),
            const SizedBox(height: 8),
            FeeBreakdownCard(
              title: 'Live Escrow Fee Breakdown',
              rows: rows,
              footerNote:
                  'Commission %, GST %, and payer split are synced live from backend Monetization Settings.',
            ),
          ],
        );
      },
    );
  }

  String _payerModeLabel(String raw) {
    switch (raw.toUpperCase()) {
      case 'BRAND_ADDED':
        return 'BRAND_ADDED (Added to Brand)';
      case 'SPLIT':
        return 'SPLIT (Shared 50/50)';
      case 'CREATOR_DEDUCTED':
      default:
        return 'CREATOR_DEDUCTED';
    }
  }
}
