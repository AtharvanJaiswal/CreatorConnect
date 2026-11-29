import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_72_rsvp_dialog.dart';
import 'j07_event_detail_screen.dart';

/// J03: City Events & Meetups (SCR-040)
class J03EventsScreen extends ConsumerStatefulWidget {
  final String city;

  const J03EventsScreen({super.key, required this.city});

  @override
  ConsumerState<J03EventsScreen> createState() => _J03EventsScreenState();
}

class _J03EventsScreenState extends ConsumerState<J03EventsScreen> {
  String _filter = 'All'; // 'All', 'Meetups', 'Workshops'

  void _openRsvpModal(CommunityEventItem event) {
    Dlg72RsvpDialog.show(
      context,
      event: event,
      onConfirmRsvp: (guestCount) async {
        await ref.read(communityEventsProvider.notifier).toggleRsvp(event.id);
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('RSVP confirmed for ${event.title}!'),
              backgroundColor: AppColors.success,
              behavior: SnackBarBehavior.floating,
            ),
          );
        }
      },
      onCancelRsvp: () async {
        await ref.read(communityEventsProvider.notifier).toggleRsvp(event.id);
        if (mounted) {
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
    final eventsAsync = ref.watch(communityEventsProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('City Events & Meetups', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
            Text('🇮🇳 ${widget.city} Hub', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
          ],
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Filter Bar
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              color: AppColors.surface,
              child: Row(
                children: [
                  _buildChip('All', 'All Events'),
                  const SizedBox(width: 8),
                  _buildChip('Meetups', 'Meetups'),
                  const SizedBox(width: 8),
                  _buildChip('Workshops', 'Workshops'),
                ],
              ),
            ),
            const Divider(height: 1),

            Expanded(
              child: eventsAsync.when(
                data: (events) {
                  if (events.isEmpty) {
                    return Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text('🎉', style: TextStyle(fontSize: 38)),
                          const SizedBox(height: 10),
                          Text('No upcoming events in ${widget.city}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                          const SizedBox(height: 4),
                          const Text('Stay tuned for upcoming community mixers and workshops.', style: TextStyle(color: AppColors.textMuted, fontSize: 11)),
                        ],
                      ),
                    );
                  }

                  return RefreshIndicator(
                    onRefresh: () async {
                      await ref.read(communityEventsProvider.notifier).fetchEvents();
                    },
                    child: ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                      itemCount: events.length,
                      itemBuilder: (context, index) {
                        final event = events[index];
                        return _buildEventCard(event);
                      },
                    ),
                  );
                },
                loading: () => const Center(child: CircularProgressIndicator(color: AppColors.primary)),
                error: (e, _) => Center(child: Text('Error loading events: $e')),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildChip(String key, String label) {
    final isSelected = _filter == key;
    return ChoiceChip(
      label: Text(label),
      selected: isSelected,
      onSelected: (_) => setState(() => _filter = key),
      selectedColor: AppColors.textPrimary,
      backgroundColor: AppColors.backgroundPrimary,
      labelStyle: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w800,
        color: isSelected ? Colors.white : AppColors.textPrimary,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: BorderSide(color: isSelected ? AppColors.textPrimary : AppColors.border),
      ),
      showCheckmark: false,
    );
  }

  Widget _buildEventCard(CommunityEventItem event) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: event.isOfficial ? const Color(0xFFFFFDF7) : AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: event.isOfficial ? const Color(0xFFFFD54F) : AppColors.border,
          width: event.isOfficial ? 1.5 : 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 8,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      padding: const EdgeInsets.all(14),
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => J07EventDetailScreen(event: event)),
          );
        },
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                if (event.isOfficial) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2.5),
                    decoration: BoxDecoration(
                      color: AppColors.primary,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Text(
                      'OFFICIAL MEETUP',
                      style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                Text(
                  '${event.eventDate.day}/${event.eventDate.month} · ${event.eventDate.hour}:${event.eventDate.minute.toString().padLeft(2, '0')} IST',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: event.isOfficial ? const Color(0xFF8A6700) : AppColors.textMuted,
                  ),
                ),
                const Spacer(),
                if (event.isFull)
                  const Text('Full / Sold Out', style: TextStyle(fontSize: 10, color: AppColors.error, fontWeight: FontWeight.w700))
                else if (event.capacity != null)
                  Text('${event.capacity! - event.rsvpCount} spots left', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
              ],
            ),
            const SizedBox(height: 8),
            Text(event.title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
            const SizedBox(height: 3),
            Row(
              children: [
                const Icon(Icons.location_on_outlined, size: 13, color: AppColors.textMuted),
                const SizedBox(width: 3),
                Expanded(
                  child: Text(
                    '${event.venue}, ${event.city}',
                    style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              event.description,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.4),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Text(
                  '${event.rsvpCount} Attending',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.textSecondary),
                ),
                const Spacer(),
                ElevatedButton(
                  onPressed: event.isFull && !event.isRsvpd ? null : () => _openRsvpModal(event),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: event.isRsvpd ? AppColors.primary : AppColors.textPrimary,
                    foregroundColor: event.isRsvpd ? AppColors.textPrimary : Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  ),
                  child: Text(
                    event.isRsvpd ? 'RSVP (Going ✓)' : (event.isFull ? 'Full' : 'RSVP Now'),
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
