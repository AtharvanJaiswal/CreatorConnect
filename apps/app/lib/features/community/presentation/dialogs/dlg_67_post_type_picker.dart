import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';

/// DLG-67: Post Type Picker Action Sheet
class Dlg67PostTypePicker extends StatelessWidget {
  final CommunityPostType selectedType;
  final bool allowAnnouncement;

  const Dlg67PostTypePicker({
    super.key,
    required this.selectedType,
    this.allowAnnouncement = false,
  });

  static Future<CommunityPostType?> show(
    BuildContext context, {
    required CommunityPostType current,
    bool allowAnnouncement = false,
  }) {
    return showModalBottomSheet<CommunityPostType>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Dlg67PostTypePicker(
        selectedType: current,
        allowAnnouncement: allowAnnouncement,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = [
      (
        CommunityPostType.discussion,
        '💬 Discussion',
        'Ask questions, share creative workflows, and discuss local craft.',
      ),
      (
        CommunityPostType.opportunity,
        '💼 Opportunity',
        'Post paid creator gigs, casting calls, and collaborative projects.',
      ),
      (
        CommunityPostType.event,
        '🎉 Event',
        'Meetups, photo walks, gallery showings, and studio mixers.',
      ),
      (
        CommunityPostType.question,
        '❓ Question',
        'Seek studio recommendations, gear rentals, or rates feedback.',
      ),
      if (allowAnnouncement)
        (
          CommunityPostType.announcement,
          '📢 Official Announcement',
          'City hub updates and platform partner notices.',
        ),
    ];

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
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
          const Text(
            'Select Post Type',
            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
          const SizedBox(height: 4),
          const Text(
            'Categorize your post to reach the right creators in this city hub.',
            style: TextStyle(color: AppColors.textMuted, fontSize: 11.5),
          ),
          const SizedBox(height: 12),
          for (final item in items) ...[
            InkWell(
              onTap: () => Navigator.pop(context, item.$1),
              borderRadius: BorderRadius.circular(12),
              child: Container(
                margin: const EdgeInsets.only(bottom: 6),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: selectedType == item.$1
                      ? const Color(0xFFFFF9E6)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: selectedType == item.$1
                        ? AppColors.primary
                        : AppColors.border.withValues(alpha: 0.5),
                    width: selectedType == item.$1 ? 1.5 : 1,
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.$2,
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 13,
                              color: selectedType == item.$1
                                  ? AppColors.textPrimary
                                  : AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            item.$3,
                            style: const TextStyle(
                              fontSize: 10.5,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (selectedType == item.$1)
                      const Icon(
                        Icons.check_circle_rounded,
                        color: AppColors.textPrimary,
                        size: 18,
                      ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
