import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-73: Convert Opportunity to Formal Assignment Dialog
/// Enables authors to transition a community gig post into an escrow-backed assignment.
class Dlg73ConvertAssignmentDialog extends StatelessWidget {
  final String opportunityTitle;
  final VoidCallback onConfirmConvert;

  const Dlg73ConvertAssignmentDialog({
    super.key,
    required this.opportunityTitle,
    required this.onConfirmConvert,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String opportunityTitle,
    required VoidCallback onConfirmConvert,
  }) {
    return showDialog<bool>(
      context: context,
      builder: (ctx) => Dlg73ConvertAssignmentDialog(
        opportunityTitle: opportunityTitle,
        onConfirmConvert: onConfirmConvert,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      backgroundColor: AppColors.surface,
      title: const Row(
        children: [
          Icon(Icons.transform_rounded, color: AppColors.primary, size: 24),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Convert to Public Assignment?',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
            ),
          ),
        ],
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Convert "$opportunityTitle" into a full public assignment to unlock structured applicant reviews, milestones, and Razorpay escrow protection.',
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textPrimary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFF0FDF4),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFF86EFAC)),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'What converts:',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 10.5,
                    color: Color(0xFF166534),
                  ),
                ),
                SizedBox(height: 3),
                Text(
                  '• Opens Brief Wizard prefilled with title, description & city',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF166534)),
                ),
                Text(
                  '• Allows setting Fixed / Day Rate ₹ budget limits & escrow',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF166534)),
                ),
                Text(
                  '• Create a new post afterward to link that assignment ID',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF166534)),
                ),
              ],
            ),
          ),
        ],
      ),
      actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      actions: [
        OutlinedButton(
          onPressed: () => Navigator.pop(context, false),
          style: OutlinedButton.styleFrom(
            side: const BorderSide(color: AppColors.border),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          child: const Text(
            'Cancel',
            style: TextStyle(
              color: AppColors.textSecondary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        ElevatedButton(
          onPressed: () {
            Navigator.pop(context, true);
            onConfirmConvert();
          },
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: AppColors.textPrimary,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          child: const Text(
            'Convert Brief',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
        ),
      ],
    );
  }
}
