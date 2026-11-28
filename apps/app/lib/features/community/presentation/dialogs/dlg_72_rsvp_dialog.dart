import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';

/// DLG-72: Event RSVP & Guest Selection Dialog
class Dlg72RsvpDialog extends StatefulWidget {
  final CommunityEventItem event;
  final ValueChanged<int> onConfirmRsvp;
  final VoidCallback onCancelRsvp;

  const Dlg72RsvpDialog({
    super.key,
    required this.event,
    required this.onConfirmRsvp,
    required this.onCancelRsvp,
  });

  static Future<void> show(
    BuildContext context, {
    required CommunityEventItem event,
    required ValueChanged<int> onConfirmRsvp,
    required VoidCallback onCancelRsvp,
  }) {
    return showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Dlg72RsvpDialog(
        event: event,
        onConfirmRsvp: onConfirmRsvp,
        onCancelRsvp: onCancelRsvp,
      ),
    );
  }

  @override
  State<Dlg72RsvpDialog> createState() => _Dlg72RsvpDialogState();
}

class _Dlg72RsvpDialogState extends State<Dlg72RsvpDialog> {
  int _guestCount = 0; // 0 = Just Me, 1 = +1, 2 = +2
  final TextEditingController _noteController = TextEditingController();

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, 14, 20, 24 + bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 38,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(
              'RSVP — ${widget.event.title}',
              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
            ),
            const SizedBox(height: 4),
            Text(
              '${widget.event.venue} · ${widget.event.city}',
              style: const TextStyle(color: AppColors.textMuted, fontSize: 11),
            ),
            const SizedBox(height: 16),
            const Text(
              'Guest Count',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                _buildGuestChip(0, 'Just Me'),
                const SizedBox(width: 8),
                _buildGuestChip(1, '+1 Guest'),
                const SizedBox(width: 8),
                _buildGuestChip(2, '+2 Guests'),
              ],
            ),
            const SizedBox(height: 16),
            const Text(
              'Dietary / Accessibility (Optional)',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _noteController,
              style: const TextStyle(fontSize: 12),
              decoration: InputDecoration(
                hintText: 'e.g. Vegetarian, wheelchair access...',
                hintStyle: const TextStyle(color: AppColors.textMuted, fontSize: 11.5),
                filled: true,
                fillColor: AppColors.backgroundPrimary,
                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppColors.border),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppColors.border),
                ),
              ),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                if (widget.event.isRsvpd) ...[
                  Expanded(
                    flex: 1,
                    child: OutlinedButton(
                      onPressed: () {
                        widget.onCancelRsvp();
                        Navigator.pop(context);
                      },
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(color: AppColors.error, width: 1.2),
                        foregroundColor: AppColors.error,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                      child: const Text('Cancel RSVP', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 11)),
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: () {
                      widget.onConfirmRsvp(_guestCount);
                      Navigator.pop(context);
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text(
                      'Confirm Attendance',
                      style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildGuestChip(int count, String label) {
    final isSelected = _guestCount == count;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _guestCount = count),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: isSelected ? AppColors.textPrimary : AppColors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isSelected ? AppColors.textPrimary : AppColors.border,
              width: 1.2,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              color: isSelected ? Colors.white : AppColors.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}
