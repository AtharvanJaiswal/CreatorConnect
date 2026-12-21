import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';

/// DLG-72: Event RSVP Dialog
/// Backend confirms 1 individual RSVP per verified account (no guest-count field).
class Dlg72RsvpDialog extends StatelessWidget {
  final CommunityEventItem event;
  final VoidCallback onConfirmRsvp;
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
    required VoidCallback onConfirmRsvp,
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
  Widget build(BuildContext context) {
    final spotsLeft = event.capacity != null
        ? (event.capacity! - event.rsvpCount).clamp(0, event.capacity!)
        : null;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.disabled,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  'RSVP — ${event.title}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 16.5,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '📍 ${event.venue} · ${event.city} (${event.timezone})',
                  style: const TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundPrimary,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.border, width: 1.2),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${event.rsvpCount} Confirmed',
                              style: const TextStyle(
                                fontWeight: FontWeight.w900,
                                fontSize: 13.5,
                              ),
                            ),
                            Text(
                              spotsLeft != null
                                  ? '$spotsLeft spots remaining of ${event.capacity}'
                                  : 'Individual account registration',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: event.isRsvpd
                              ? AppColors.successBg
                              : AppColors.surface,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: event.isRsvpd
                                ? AppColors.success
                                : AppColors.border,
                          ),
                        ),
                        child: Text(
                          event.isRsvpd ? 'Going ✓' : 'Not Going',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: event.isRsvpd
                                ? AppColors.success
                                : AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (event.isCancelled) ...[
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.errorBg,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.error.withValues(alpha: 0.35),
                      ),
                    ),
                    child: Text(
                      'Event Cancelled${event.cancellationReason != null ? ': ${event.cancellationReason}' : ''}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.error,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 18),
                if (event.isRsvpd) ...[
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: event.isCancelled
                          ? null
                          : () {
                              Navigator.pop(context);
                              onCancelRsvp();
                            },
                      style: OutlinedButton.styleFrom(
                        side: const BorderSide(
                          color: AppColors.error,
                          width: 1.4,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                        minimumSize: const Size(0, 48),
                      ),
                      child: const Text(
                        'Cancel Attendance',
                        style: TextStyle(
                          color: AppColors.error,
                          fontWeight: FontWeight.w800,
                          fontSize: 13.5,
                        ),
                      ),
                    ),
                  ),
                ] else ...[
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: (!event.canRsvp)
                          ? null
                          : () {
                              Navigator.pop(context);
                              onConfirmRsvp();
                            },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        disabledBackgroundColor: AppColors.border,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                        minimumSize: const Size(0, 48),
                      ),
                      child: Text(
                        event.isFull ? 'Event Full' : 'Confirm Attendance',
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 13.5,
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
