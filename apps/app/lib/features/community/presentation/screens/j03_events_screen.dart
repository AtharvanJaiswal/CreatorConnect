import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_72_rsvp_dialog.dart';
import '../widgets/community_feed_cards.dart';
import '../widgets/create_event_sheet.dart';
import 'j07_event_detail_screen.dart';

/// J03: City & Community Events & Meetups (SCR-040)
class J03EventsScreen extends ConsumerStatefulWidget {
  final String city;
  final ManagedCommunity? community;

  const J03EventsScreen({super.key, required this.city, this.community});

  @override
  ConsumerState<J03EventsScreen> createState() => _J03EventsScreenState();
}

class _J03EventsScreenState extends ConsumerState<J03EventsScreen> {
  String _filter = 'All'; // 'All', 'Official', 'Going'

  void _openRsvpModal(CommunityEventItem event) {
    Dlg72RsvpDialog.show(
      context,
      event: event,
      onConfirmRsvp: () async {
        final res = await ref
            .read(communityEventsProvider.notifier)
            .toggleRsvp(event.id, currentlyRsvpd: false);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              res.ok
                  ? 'RSVP confirmed for ${event.title}!'
                  : (res.error ?? 'Could not confirm RSVP.'),
            ),
            backgroundColor: res.ok ? AppColors.success : AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      },
      onCancelRsvp: () async {
        final res = await ref
            .read(communityEventsProvider.notifier)
            .toggleRsvp(event.id, currentlyRsvpd: true);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              res.ok
                  ? 'RSVP cancelled.'
                  : (res.error ?? 'Could not cancel RSVP.'),
            ),
            backgroundColor: res.ok ? AppColors.textPrimary : AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final eventsAsync = ref.watch(communityEventsProvider);
    final activeComm = widget.community ?? ref.watch(activeCommunityProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text.rich(
              TextSpan(
                style: AppTypography.headingMedium().copyWith(
                  fontSize: 19,
                  fontWeight: FontWeight.w900,
                  color: AppColors.textPrimary,
                ),
                children: [
                  const TextSpan(text: 'City '),
                  TextSpan(
                    text: 'events',
                    style: AppTypography.editorialWord(
                      fontSize: 22,
                      color: AppColors.accentGold,
                    ),
                  ),
                ],
              ),
            ),
            Text(
              '🇮🇳 ${activeComm?.name ?? '${widget.city} Hub'}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11.5,
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: ElevatedButton(
              onPressed: () => CreateCommunityEventSheet.show(
                context,
                ref,
                city: widget.city,
                community: activeComm,
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.textPrimary,
                foregroundColor: Colors.white,
                minimumSize: const Size(0, 38),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
                elevation: 0,
              ),
              child: const Text(
                '+ Event',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            Container(
              width: double.infinity,
              color: AppColors.surface,
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _buildChip('All', 'All Events'),
                    const SizedBox(width: 8),
                    _buildChip('Official', 'Official'),
                    const SizedBox(width: 8),
                    _buildChip('Going', 'My RSVPs'),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: AppColors.border),
            Expanded(
              child: eventsAsync.when(
                data: (pageState) {
                  final events = pageState.items.where((ev) {
                    if (_filter == 'Official') return ev.isOfficial;
                    if (_filter == 'Going') return ev.isRsvpd;
                    return true;
                  }).toList();

                  if (events.isEmpty) {
                    return Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Text('🎉', style: TextStyle(fontSize: 40)),
                            const SizedBox(height: 10),
                            Text(
                              'No upcoming events in ${activeComm?.name ?? widget.city}',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'Host a meetup or check back soon.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 13,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }

                  return RefreshIndicator(
                    color: AppColors.textPrimary,
                    backgroundColor: AppColors.primary,
                    onRefresh: () => ref
                        .read(communityEventsProvider.notifier)
                        .fetchEvents(),
                    child: ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
                      itemCount: events.length + (pageState.hasMore ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (index == events.length) {
                          return Center(
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              child: pageState.isLoadingMore
                                  ? const CircularProgressIndicator(
                                      color: AppColors.primary,
                                    )
                                  : OutlinedButton(
                                      onPressed: () => ref
                                          .read(
                                            communityEventsProvider.notifier,
                                          )
                                          .loadMore(),
                                      style: OutlinedButton.styleFrom(
                                        minimumSize: const Size(0, 48),
                                      ),
                                      child: const Text('Load More Events'),
                                    ),
                            ),
                          );
                        }
                        final event = events[index];
                        return CommunityAnimatedCard(
                          key: ValueKey('ev-${event.id}'),
                          index: index,
                          child: CommunityEventCard(
                            event: event,
                            onOpenDetail: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) =>
                                      J07EventDetailScreen(event: event),
                                ),
                              );
                            },
                            onRsvpTap: () => _openRsvpModal(event),
                            onOrganizerTap: () {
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
                          ),
                        );
                      },
                    ),
                  );
                },
                loading: () => ListView(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
                  children: const [CommunityFeedSkeleton(itemCount: 3)],
                ),
                error: (e, _) => Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Container(
                      padding: const EdgeInsets.all(22),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.wifi_off_rounded,
                            size: 34,
                            color: AppColors.textMuted,
                          ),
                          const SizedBox(height: 10),
                          Text(
                            communityFriendlyError(
                              e,
                              fallback: 'Could not load community events.',
                            ),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 13.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton.icon(
                            onPressed: () => ref
                                .read(communityEventsProvider.notifier)
                                .fetchEvents(),
                            icon: const Icon(Icons.refresh_rounded, size: 18),
                            label: const Text('Retry'),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(0, 48),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildChip(String key, String label) {
    final isSelected = _filter == key;
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: () => setState(() => _filter = key),
        borderRadius: BorderRadius.circular(999),
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          decoration: BoxDecoration(
            color: isSelected
                ? AppColors.textPrimary
                : AppColors.backgroundPrimary,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: isSelected ? AppColors.textPrimary : AppColors.border,
              width: 1.4,
            ),
          ),
          child: Center(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: isSelected ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
