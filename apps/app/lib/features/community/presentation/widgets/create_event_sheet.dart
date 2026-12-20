import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';

/// Shared modal bottom sheet for creating a real community event via
/// POST /api/v1/communities/:idOrSlug/events or POST /api/v1/community/events.
class CreateCommunityEventSheet {
  static Future<CommunityEventItem?> show(
    BuildContext context,
    WidgetRef ref, {
    required String city,
    ManagedCommunity? community,
  }) async {
    final activeCommunity = community ?? ref.read(activeCommunityProvider);
    if (activeCommunity != null && activeCommunity.requiresMembershipToWrite) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            activeCommunity.isPending
                ? 'Your membership request is pending moderator approval before creating events.'
                : 'Join ${activeCommunity.name} before creating a community event.',
          ),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return null;
    }

    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final venueCtrl = TextEditingController();
    final capacityCtrl = TextEditingController();
    DateTime selectedDate = DateTime.now().add(
      const Duration(days: 3, hours: 2),
    );
    String? errorMsg;
    var isSubmitting = false;

    final created = await showModalBottomSheet<CommunityEventItem>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
          return SafeArea(
            top: false,
            child: Container(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.sizeOf(ctx).height * 0.9,
              ),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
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
                          color: AppColors.border,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Host Community Event',
                                style: TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 18,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                activeCommunity != null
                                    ? 'Publishing to ${activeCommunity.name}'
                                    : 'Publishing to $city Hub',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          tooltip: 'Close',
                          onPressed:
                              isSubmitting ? null : () => Navigator.pop(ctx),
                          icon: const Icon(Icons.close_rounded),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    TextField(
                      controller: titleCtrl,
                      maxLength: 200,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'Event Title * (3–200 chars)',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: venueCtrl,
                      maxLength: 255,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'Venue or Location * (3–255 chars)',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: descCtrl,
                      minLines: 3,
                      maxLines: 5,
                      decoration: const InputDecoration(
                        labelText: 'Description * (min 10 chars)',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: capacityCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Capacity Limit (optional, 1–10000)',
                      ),
                    ),
                    const SizedBox(height: 10),
                    InkWell(
                      onTap: () async {
                        final pickedDate = await showDatePicker(
                          context: ctx,
                          initialDate: selectedDate,
                          firstDate: DateTime.now(),
                          lastDate:
                              DateTime.now().add(const Duration(days: 365)),
                        );
                        if (pickedDate == null || !ctx.mounted) return;
                        final pickedTime = await showTimePicker(
                          context: ctx,
                          initialTime: TimeOfDay.fromDateTime(selectedDate),
                        );
                        if (!ctx.mounted) return;
                        setModalState(() {
                          selectedDate = DateTime(
                            pickedDate.year,
                            pickedDate.month,
                            pickedDate.day,
                            pickedTime?.hour ?? selectedDate.hour,
                            pickedTime?.minute ?? selectedDate.minute,
                          );
                        });
                      },
                      borderRadius: BorderRadius.circular(14),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.backgroundPrimary,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.event_rounded,
                              color: AppColors.textPrimary,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${selectedDate.day}/${selectedDate.month}/${selectedDate.year} · ${selectedDate.hour}:${selectedDate.minute.toString().padLeft(2, '0')}',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13.5,
                                    ),
                                  ),
                                  const Text(
                                    'Tap to change date & time',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textSecondary,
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
                    if (errorMsg != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        errorMsg!,
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppColors.error,
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: isSubmitting
                            ? null
                            : () async {
                                final title = titleCtrl.text.trim();
                                final venue = venueCtrl.text.trim();
                                final desc = descCtrl.text.trim();
                                final capRaw = capacityCtrl.text.trim();
                                final cap =
                                    capRaw.isEmpty ? null : int.tryParse(capRaw);
                                if (title.length < 3 ||
                                    venue.length < 3 ||
                                    desc.length < 10) {
                                  setModalState(() {
                                    errorMsg =
                                        'Title (3+), venue (3+), and description (10+) are required.';
                                  });
                                  return;
                                }
                                if (capRaw.isNotEmpty &&
                                    (cap == null || cap < 1 || cap > 10000)) {
                                  setModalState(() {
                                    errorMsg =
                                        'Capacity must be between 1 and 10000.';
                                  });
                                  return;
                                }
                                setModalState(() {
                                  isSubmitting = true;
                                  errorMsg = null;
                                });
                                try {
                                  final ds = ref.read(
                                    communityRemoteDataSourceProvider,
                                  );
                                  final newEvent = await ds.createEvent(
                                    communityId: activeCommunity?.id,
                                    city: activeCommunity?.city ?? city,
                                    title: title,
                                    description: desc,
                                    venue: venue,
                                    eventDate:
                                        selectedDate.toUtc().toIso8601String(),
                                    capacity: cap,
                                  );
                                  if (ctx.mounted) {
                                    Navigator.pop(ctx, newEvent);
                                  }
                                } catch (e) {
                                  if (ctx.mounted) {
                                    setModalState(() {
                                      isSubmitting = false;
                                      errorMsg = communityFriendlyError(
                                        e,
                                        fallback: 'Could not create event.',
                                      );
                                    });
                                  }
                                }
                              },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size.fromHeight(50),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: isSubmitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.textPrimary,
                                ),
                              )
                            : const Text(
                                'Publish Event',
                                style: TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 14.5,
                                ),
                              ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );

    titleCtrl.dispose();
    descCtrl.dispose();
    venueCtrl.dispose();
    capacityCtrl.dispose();

    if (created != null && context.mounted) {
      ref.read(communityEventsProvider.notifier).upsertEventLocal(created);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Event "${created.title}" published!'),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
    return created;
  }
}
