import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../membership/providers/membership_providers.dart';
import '../../../membership/widgets/module_l_theme.dart';
import '../widgets/project_escrow_quote_widget.dart';

/// B08: Dedicated Brand / Shared Escrow Fee Quote screen backed by `/api/v1/payments/quote`.
class EscrowQuoteScreen extends ConsumerStatefulWidget {
  final int initialAmountRupees;

  const EscrowQuoteScreen({super.key, this.initialAmountRupees = 10000});

  @override
  ConsumerState<EscrowQuoteScreen> createState() => _EscrowQuoteScreenState();
}

class _EscrowQuoteScreenState extends ConsumerState<EscrowQuoteScreen> {
  late final TextEditingController _amountCtrl;
  late int _amountPaise;

  @override
  void initState() {
    super.initState();
    final initial = widget.initialAmountRupees > 0
        ? widget.initialAmountRupees
        : 10000;
    _amountCtrl = TextEditingController(text: initial.toString());
    _amountPaise = initial * 100;
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(membershipRoleProvider);
    final isBrand = role.apiValue == 'BRAND';
    return Scaffold(
      backgroundColor: ModuleLColors.canvas,
      appBar: AppBar(
        backgroundColor: ModuleLColors.canvas,
        title: const Text(
          'Escrow Fee Quote',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ModuleLCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Project Amount (₹)',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _amountCtrl,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  decoration: InputDecoration(
                    prefixText: '₹ ',
                    filled: true,
                    fillColor: ModuleLColors.canvas,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  onChanged: (val) {
                    final rupees = int.tryParse(val.trim()) ?? 0;
                    setState(() {
                      _amountPaise = rupees * 100;
                    });
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          ProjectEscrowQuoteWidget(
            amountPaise: _amountPaise,
            showBrandView: isBrand,
          ),
        ],
      ),
    );
  }
}
