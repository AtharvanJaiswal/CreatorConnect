import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_72_rsvp_dialog.dart';
import '../dialogs/dlg_95_safety_report_dialog.dart';

/// J07: Event Detail & RSVP Screen (SCR-044)
class J07EventDetailScreen extends ConsumerStatefulWidget {
  final CommunityEventItem event;

  const J07EventDetailScreen({super.key, required this.event});

  @override
  ConsumerState<J07EventDetailScreen> createState() =>
      _J07EventDetailScreenState();
}

class _J07EventDetailScreenState extends ConsumerState<J07EventDetailScreen> {
  late CommunityEventItem _event;
  bool _isRefreshing = false;
  bool _isToggling = false;

  @override
  void initState() {
    super.initState();
    _event = widget.event;
    Future.microtask(_refreshEvent);
  }

  Future<void> _refreshEvent() async {
    if (!mounted) return;
    setState(() => _isRefreshing = true);
    try {
      final fresh = await ref
          .read(communityRemoteDataSourceProvider)
          .getEventById(_event.id);
      if (mounted) {
        setState(() {
          _event = fresh;
          _isRefreshing = false;
        });
        ref.read(communityEventsProvider.notifier).upsertEventLocal(fresh);
      }
    } catch (_) {
      if (mounted) setState(() => _isRefreshing = false);
    }
  }

  void _openRsvpModal() {
    Dlg72RsvpDialog.show(
      context,
      event: _event,
      onConfirmRsvp: () async {
        if (_isToggling) return;
        setState(() => _isToggling = true);
        final res = await ref
            .read(communityEventsProvider.notifier)
            .toggleRsvp(_event.id, currentlyRsvpd: false);
        if (!mounted) return;
        setState(() {
          _isToggling = false;
          if (res.ok) {
            _event = _event.copyWith(
              isRsvpd: res.status == 'CONFIRMED',
              rsvpCount: res.rsvpCount ?? _event.rsvpCount,
            );
          }
        });
        _showToast(
          res.ok
              ? 'RSVP confirmed for ${_event.title}!'
              : (res.error ?? 'Could not confirm RSVP.'),
          isError: !res.ok,
        );
      },
      onCancelRsvp: () async {
        if (_isToggling) return;
        setState(() => _isToggling = true);
        final res = await ref
            .read(communityEventsProvider.notifier)
            .toggleRsvp(_event.id, currentlyRsvpd: true);
        if (!mounted) return;
        setState(() {
          _isToggling = false;
          if (res.ok) {
            _event = _event.copyWith(
              isRsvpd: res.status == 'CONFIRMED',
              rsvpCount: res.rsvpCount ?? _event.rsvpCount,
            );
          }
        });
        _showToast(
          res.ok ? 'RSVP cancelled.' : (res.error ?? 'Could not cancel RSVP.'),
          isError: !res.ok,
        );
      },
    );
  }

  Future<void> _openEditEventDialog() async {
    final titleCtrl = TextEditingController(text: _event.title);
    final venueCtrl = TextEditingController(text: _event.venue);
    final descCtrl = TextEditingController(text: _event.description);
    String? errText;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          title: const Text(
            'Edit Event',
            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Title *'),
                ),
                TextField(
                  controller: venueCtrl,
                  decoration: const InputDecoration(labelText: 'Venue *'),
                ),
                TextField(
                  controller: descCtrl,
                  minLines: 2,
                  maxLines: 5,
                  decoration: const InputDecoration(labelText: 'Description *'),
                ),
                if (errText != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    errText!,
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.error,
                    ),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () {
                if (titleCtrl.text.trim().length < 3 ||
                    venueCtrl.text.trim().length < 3 ||
                    descCtrl.text.trim().length < 10) {
                  setLocal(() {
                    errText =
                        'Title (3+), venue (3+), description (10+) required.';
                  });
                  return;
                }
                Navigator.pop(ctx, true);
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
              ),
              child: const Text(
                'Save',
                style: TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
          ],
        ),
      ),
    );

    if (saved == true && mounted) {
      try {
        final updated = await ref
            .read(communityRemoteDataSourceProvider)
            .updateEvent(
              _event.id,
              title: titleCtrl.text.trim(),
              venue: venueCtrl.text.trim(),
              description: descCtrl.text.trim(),
            );
        if (!mounted) return;
        setState(() => _event = updated);
        ref.read(communityEventsProvider.notifier).upsertEventLocal(updated);
        _showToast('Event updated.', isError: false);
      } catch (e) {
        if (!mounted) return;
        _showToast(
          communityFriendlyError(e, fallback: 'Could not update event.'),
          isError: true,
        );
      }
    }

    titleCtrl.dispose();
    venueCtrl.dispose();
    descCtrl.dispose();
  }

  Future<void> _cancelEventFlow() async {
    final reasonCtrl = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Cancel Event?',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: TextField(
          controller: reasonCtrl,
          maxLines: 2,
          decoration: const InputDecoration(
            hintText: 'Provide cancellation reason (min 3 chars)...',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep Event'),
          ),
          ElevatedButton(
            onPressed: () {
              if (reasonCtrl.text.trim().length >= 3) {
                Navigator.pop(ctx, true);
              }
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.white,
            ),
            child: const Text('Confirm Cancel'),
          ),
        ],
      ),
    );

    if (confirm == true && mounted) {
      try {
        final cancelled = await ref
            .read(communityRemoteDataSourceProvider)
            .cancelEvent(_event.id, reason: reasonCtrl.text.trim());
        if (!mounted) return;
        setState(() => _event = cancelled);
        ref.read(communityEventsProvider.notifier).upsertEventLocal(cancelled);
        _showToast('Event cancelled.', isError: false);
      } catch (e) {
        if (!mounted) return;
        _showToast(
          communityFriendlyError(e, fallback: 'Could not cancel event.'),
          isError: true,
        );
      }
    }

    reasonCtrl.dispose();
  }

  void _showToast(String msg, {required bool isError}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? AppColors.error : AppColors.success,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final event = _event;
    final localDate = event.eventDate.toLocal();
    final currentUserId = ref.watch(currentCommunityUserIdProvider);
    final activeCommunity = ref.watch(activeCommunityProvider);
    final isOrganizer =
        currentUserId != null && currentUserId == event.organizerId;
    final canManage =
        isOrganizer ||
        (activeCommunity != null &&
            activeCommunity.id == event.communityId &&
            activeCommunity.canModerate);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Text.rich(
          TextSpan(
            style: AppTypography.headingMedium().copyWith(
              fontSize: 18,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
            children: [
              const TextSpan(text: 'Event '),
              TextSpan(
                text: 'details',
                style: AppTypography.editorialWord(
                  fontSize: 21,
                  color: AppColors.accentGold,
                ),
              ),
            ],
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(
              Icons.share_outlined,
              color: AppColors.textPrimary,
            ),
            tooltip: 'Copy Event Link',
            onPressed: () async {
              await Clipboard.setData(
                ClipboardData(
                  text: 'https://creatorconnect.in/events/${event.id}',
                ),
              );
              if (mounted) {
                _showToast('Event link copied to clipboard.', isError: false);
              }
            },
          ),
          PopupMenuButton<String>(
            onSelected: (choice) {
              if (choice == 'edit') {
                _openEditEventDialog();
              } else if (choice == 'cancel') {
                _cancelEventFlow();
              } else if (choice == 'report') {
                Dlg95SafetyReportDialog.show(
                  context,
                  targetType: 'COMMUNITY_EVENT',
                  targetId: event.id,
                  targetLabel: 'Event',
                );
              }
            },
            itemBuilder: (_) => [
              if (canManage && !event.isCancelled) ...[
                const PopupMenuItem(value: 'edit', child: Text('Edit Event')),
                const PopupMenuItem(
                  value: 'cancel',
                  child: Text(
                    'Cancel Event',
                    style: TextStyle(color: AppColors.error),
                  ),
                ),
              ],
              if (!isOrganizer)
                const PopupMenuItem(
                  value: 'report',
                  child: Text('Report Event'),
                ),
            ],
          ),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _refreshEvent,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (_isRefreshing) const LinearProgressIndicator(minHeight: 2),
              if (event.isCancelled) ...[
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Text(
                    'Event Cancelled${event.cancellationReason != null ? ' — ${event.cancellationReason}' : ''}',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 12,
                      color: AppColors.error,
                    ),
                  ),
                ),
              ],

              // Default Event Visual Banner (never fabricates photos)
              ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: SizedBox(
                  height: 112,
                  width: double.infinity,
                  child: CreatorDefaultImageTemplate(
                    height: 112,
                    accentColor: event.isOfficial
                        ? AppColors.primary
                        : AppColors.secondary,
                    icon: Icons.event_available_rounded,
                    label: event.isOfficial ? 'Official Meetup' : 'City Event',
                  ),
                ),
              ),
              const SizedBox(height: 12),

              // Event Header Card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.primary,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Column(
                            children: [
                              Text(
                                _getMonth(localDate),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 10,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              Text(
                                '${localDate.day}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 18,
                                  color: AppColors.textPrimary,
                                ),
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
                                style: const TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 16,
                                  height: 1.25,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '${event.city} · ${event.timezone}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppColors.textMuted,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Divider(),
                    const SizedBox(height: 12),
                    _buildInfoRow(
                      icon: Icons.calendar_today_rounded,
                      title: 'Date & Time',
                      subtitle:
                          '${_formatFullDate(localDate)} · ${localDate.hour}:${localDate.minute.toString().padLeft(2, '0')} (${event.timezone})',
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
                      subtitle:
                          '${event.rsvpCount} creators registered${event.capacity != null ? ' · Limit ${event.capacity}' : ''}',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Organizer Card
              GestureDetector(
                onTap: () {
                  if (event.organizer.id.isNotEmpty) {
                    Navigator.pushNamed(
                      context,
                      '/profile/detail',
                      arguments: {
                        'id': event.organizer.id,
                        'role': event.organizer.role,
                      },
                    );
                  }
                },
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      CreatorAvatarImage(
                        imageUrl: event.organizer.avatarUrl,
                        name: event.organizer.name,
                        size: 40,
                        borderRadius: 20,
                        backgroundColor: AppColors.secondary,
                        foregroundColor: AppColors.textPrimary,
                        borderColor: AppColors.border,
                        borderWidth: 1,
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
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w900,
                                    fontSize: 13,
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 6,
                                    vertical: 1.5,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.primary,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: const Text(
                                    'Host',
                                    style: TextStyle(
                                      fontSize: 8.5,
                                      fontWeight: FontWeight.w900,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${event.organizer.role ?? 'Creator'} · Event Organizer',
                              style: const TextStyle(
                                fontSize: 10.5,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Icon(
                        Icons.chevron_right_rounded,
                        color: AppColors.textMuted,
                      ),
                    ],
                  ),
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
                    const Text(
                      'About This Event',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      event.description.isNotEmpty
                          ? event.description
                          : 'Loading event description...',
                      style: const TextStyle(
                        fontSize: 12.5,
                        height: 1.5,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      bottomNavigationBar: Container(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        decoration: const BoxDecoration(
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
                    event.isCancelled
                        ? 'Event Cancelled'
                        : event.isRsvpd
                        ? 'You are registered! 🎉'
                        : 'Open Registration',
                    style: TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 13,
                      color: event.isCancelled
                          ? AppColors.error
                          : event.isRsvpd
                          ? AppColors.success
                          : AppColors.textPrimary,
                    ),
                  ),
                  Text(
                    '${event.rsvpCount} attending',
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
            ElevatedButton(
              onPressed: (_isToggling || !event.canRsvp)
                  ? null
                  : _openRsvpModal,
              style: ElevatedButton.styleFrom(
                backgroundColor: event.isRsvpd
                    ? AppColors.border
                    : AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 12,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
                elevation: 0,
              ),
              child: _isToggling
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppColors.textPrimary,
                      ),
                    )
                  : Text(
                      event.isCancelled
                          ? 'Cancelled'
                          : event.isRsvpd
                          ? 'Manage RSVP'
                          : (event.isFull ? 'Event Full' : 'RSVP Now'),
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 13,
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoRow({
    required IconData icon,
    required String title,
    required String subtitle,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: AppColors.textPrimary),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 10.5,
                  color: AppColors.textMuted,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 12,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  String _getMonth(DateTime dt) {
    const months = [
      'JAN',
      'FEB',
      'MAR',
      'APR',
      'MAY',
      'JUN',
      'JUL',
      'AUG',
      'SEP',
      'OCT',
      'NOV',
      'DEC',
    ];
    return months[dt.month - 1];
  }

  String _formatFullDate(DateTime dt) {
    const days = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    return '${days[dt.weekday - 1]}, ${dt.day} ${months[dt.month - 1]} ${dt.year}';
  }
}
