import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_72_rsvp_dialog.dart';

/// J07: Event Detail & RSVP Screen (SCR-044)
class J07EventDetailScreen extends ConsumerStatefulWidget {
  final CommunityEventItem event;

  const J07EventDetailScreen({super.key, required this.event});

  @override
  ConsumerState<J07EventDetailScreen> createState() => _J07EventDetailScreenState();
}

class _J07EventDetailScreenState extends ConsumerState<J07EventDetailScreen> {
  late bool _isRsvpd;
  late int _rsvpCount;
  bool _isToggling = false;

  @override
  void initState() {
    super.initState();
    _isRsvpd = widget.event.isRsvpd;
    _rsvpCount = widget.event.rsvpCount;
  }

  void _openRsvpModal() {
    Dlg72RsvpDialog.show(
      context,
      event: widget.event,
      onConfirmRsvp: (guestCount) async {
        setState(() => _isToggling = true);
        final success = await ref.read(communityEventsProvider.notifier).toggleRsvp(widget.event.id);
        if (mounted) {
          setState(() {
            _isToggling = false;
            if (success) {
              _isRsvpd = true;
              _rsvpCount += (guestCount + 1);
            }
          });
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('RSVP confirmed for ${widget.event.title}!'),
              backgroundColor: AppColors.success,
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
      },
      onCancelRsvp: () async {
        setState(() => _isToggling = true);
        final success = await ref.read(communityEventsProvider.notifier).toggleRsvp(widget.event.id);
        if (mounted) {
          setState(() {
            _isToggling = false;
            if (success) {
              _isRsvpd = false;
              _rsvpCount = (_rsvpCount > 0) ? _rsvpCount - 1 : 0;
            }
          });
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('RSVP cancelled.'),
              backgroundColor: AppColors.textPrimary,
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final event = widget.event;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Text('Event Details', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
        actions: [
          IconButton(
            icon: const Icon(Icons.share_outlined, color: AppColors.textPrimary),
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Event link copied to clipboard'), duration: Duration(seconds: 1)),
              );
            },
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Event Header Card
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.border),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.04),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          children: [
                            Text(
                              _getMonth(event.eventDate),
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 10, color: AppColors.textPrimary),
                            ),
                            Text(
                              '${event.eventDate.day}',
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: AppColors.textPrimary),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              event.title,
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, height: 1.25),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '🇮🇳 ${event.city} City Hub',
                              style: const TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  const Divider(),
                  const SizedBox(height: 12),

                  // Event Logistics
                  _buildInfoRow(
                    icon: Icons.calendar_today_rounded,
                    title: 'Date & Time',
                    subtitle: '${_formatFullDate(event.eventDate)} · 5:00 PM IST',
                  ),
                  const SizedBox(height: 12),
                  _buildInfoRow(
                    icon: Icons.location_on_outlined,
                    title: 'Location / Venue',
                    subtitle: event.venue,
                  ),
                  const SizedBox(height: 12),
                  _buildInfoRow(
                    icon: Icons.people_outline_rounded,
                    title: 'Attendance',
                    subtitle: '$_rsvpCount creators registered${event.capacity != null ? ' · Limit ${event.capacity}' : ''}',
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Organizer Card
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  CircleAvatar(
                    radius: 20,
                    backgroundColor: AppColors.secondary,
                    backgroundImage: (event.organizer.avatarUrl != null && event.organizer.avatarUrl!.isNotEmpty)
                        ? NetworkImage(event.organizer.avatarUrl!)
                        : null,
                    child: (event.organizer.avatarUrl == null || event.organizer.avatarUrl!.isEmpty)
                        ? Text(
                            event.organizer.initials,
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: AppColors.textPrimary),
                          )
                        : null,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              event.organizer.name,
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                            ),
                            const SizedBox(width: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                              decoration: BoxDecoration(
                                color: AppColors.primary,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text('Host', style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w900)),
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${event.organizer.role ?? 'Creator'} · Event Organizer',
                          style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Description
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('About This Event', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
                  const SizedBox(height: 8),
                  Text(
                    event.description.isNotEmpty
                        ? event.description
                        : 'Join creators, photographers, editors, and directors for this local city meetup in ${event.city}. Network, share ideas, and explore local collaboration opportunities.',
                    style: const TextStyle(fontSize: 12.5, height: 1.5, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: Container(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        decoration: BoxDecoration(
          color: AppColors.surface,
          border: Border(top: BorderSide(color: AppColors.border, width: 1.2)),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _isRsvpd ? 'You are registered! 🎉' : 'Free Entry',
                    style: TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 13,
                      color: _isRsvpd ? AppColors.success : AppColors.textPrimary,
                    ),
                  ),
                  Text(
                    '$_rsvpCount attending',
                    style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                  ),
                ],
              ),
            ),
            ElevatedButton(
              onPressed: _isToggling ? null : _openRsvpModal,
              style: ElevatedButton.styleFrom(
                backgroundColor: _isRsvpd ? AppColors.border : AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                elevation: 0,
              ),
              child: _isToggling
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.textPrimary),
                    )
                  : Text(
                      _isRsvpd ? 'Manage RSVP' : 'RSVP Now',
                      style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoRow({required IconData icon, required String title, required String subtitle}) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: AppColors.textPrimary),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted, fontWeight: FontWeight.w700)),
              const SizedBox(height: 2),
              Text(subtitle, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
            ],
          ),
        ),
      ],
    );
  }

  String _getMonth(DateTime dt) {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return months[dt.month - 1];
  }

  String _formatFullDate(DateTime dt) {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return '${days[dt.weekday - 1]}, ${dt.day} ${months[dt.month - 1]} ${dt.year}';
  }
}
