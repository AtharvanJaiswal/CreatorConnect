import 'package:flutter/material.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/creator_collab_entities.dart';

/// Non-paid peer-to-peer Creative Collaboration card aligned with CreatorConnect's
/// design tokens. Deliberately contains zero currency, budget, or paid badges.
class CreatorCollabCard extends StatelessWidget {
  final CollabRequestEntity request;
  final String? currentUserId;
  final bool canExpressInterest;
  final VoidCallback onTapCard;
  final VoidCallback? onTapAuthor;
  final VoidCallback? onTapAction;
  final bool compact;

  const CreatorCollabCard({
    super.key,
    required this.request,
    this.currentUserId,
    this.canExpressInterest = true,
    required this.onTapCard,
    this.onTapAuthor,
    this.onTapAction,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    final isAuthor = request.isOwnedByUser(currentUserId);
    final hasResponded = request.viewerState?.hasResponded == true;
    final myInterestStatus = request.viewerState?.myInterestStatus;
    final effectiveStatus = request.effectiveStatus;
    final openSlots = request.totalOpenSlots;
    final deadline = request.responseDeadline;
    final deadlineMeta =
        deadline != null ? ModuleGDates.deadlineBadge(deadline) : null;

    final String actionLabel;
    final ModuleGButtonStyle actionStyle;
    if (isAuthor) {
      actionLabel = 'Manage';
      actionStyle = ModuleGButtonStyle.dark;
    } else if (hasResponded) {
      actionLabel = myInterestStatus != null
          ? 'View · ${myInterestStatus.label}'
          : 'View My Interest';
      actionStyle = ModuleGButtonStyle.outline;
    } else if (canExpressInterest &&
        effectiveStatus == CollabRequestStatus.published &&
        openSlots > 0) {
      actionLabel = 'Express Interest';
      actionStyle = ModuleGButtonStyle.primary;
    } else {
      actionLabel = 'View Details';
      actionStyle = ModuleGButtonStyle.outline;
    }

    return Padding(
      padding: EdgeInsets.only(bottom: compact ? 8 : 12),
      child: BouncingScaleTap(
        onTap: onTapCard,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: ModuleGColors.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: isAuthor ? ModuleGColors.ink : ModuleGColors.border,
              width: isAuthor ? 1.5 : 1.25,
            ),
            boxShadow: [
              BoxShadow(
                color: ModuleGColors.ink.withValues(alpha: 0.04),
                blurRadius: 10,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Top badge row: Creative Collaboration label + workMode + deadline
              Wrap(
                spacing: 6,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  const ModuleGTag(
                    label: 'Creative Collaboration',
                    tone: ModuleGTagTone.yellow,
                  ),
                  ModuleGTag(
                    label: request.workMode.label,
                    tone: ModuleGTagTone.gray,
                  ),
                  if (request.category != null &&
                      request.category!.name.trim().isNotEmpty)
                    ModuleGTag(
                      label: request.category!.name,
                      tone: ModuleGTagTone.gray,
                    ),
                  if (deadlineMeta != null)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3.5,
                      ),
                      decoration: BoxDecoration(
                        color: deadlineMeta.isExpired
                            ? ModuleGColors.errorBg
                            : (deadlineMeta.isUrgent
                                  ? ModuleGColors.warningBg
                                  : ModuleGColors.tintWarm),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: deadlineMeta.isExpired
                              ? ModuleGColors.dangerBorder
                              : ModuleGColors.border,
                        ),
                      ),
                      child: Text(
                        deadlineMeta.label,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: deadlineMeta.isExpired
                              ? ModuleGColors.error
                              : (deadlineMeta.isUrgent
                                    ? ModuleGColors.warning
                                    : ModuleGColors.textSecondary),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 11),

              // Author Identity Row
              InkWell(
                onTap: onTapAuthor,
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(
                    children: [
                      CreatorAvatarImage(
                        imageUrl: request.author.avatarUrl,
                        name: request.author.displayName,
                        size: 36,
                        borderRadius: 999,
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    request.author.displayName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w800,
                                      color: ModuleGColors.ink,
                                    ),
                                  ),
                                ),
                                if (request.author.isVerified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(
                                    Icons.verified_rounded,
                                    size: 14,
                                    color: AppColors.primaryDark,
                                  ),
                                ],
                              ],
                            ),
                            if (request.locationDisplay.isNotEmpty)
                              Text(
                                request.locationDisplay,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                  color: ModuleGColors.textMuted,
                                ),
                              ),
                          ],
                        ),
                      ),
                      if (effectiveStatus != CollabRequestStatus.published)
                        Padding(
                          padding: const EdgeInsets.only(left: 6),
                          child: ModuleGTag(
                            label: effectiveStatus.label,
                            tone: effectiveStatus == CollabRequestStatus.filled
                                ? ModuleGTagTone.mint
                                : ModuleGTagTone.red,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),

              // Title & Goal & Summary
              Text(
                request.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: ModuleGTypography.cardTitle().copyWith(fontSize: 16),
              ),
              const SizedBox(height: 4),
              Text(
                request.collaborationGoal,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              if (!compact) ...[
                const SizedBox(height: 4),
                Text(
                  request.summary,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: ModuleGTypography.body().copyWith(
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
              ],

              // Required Role Chips
              if (request.roles.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final role in request.roles.take(3))
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: role.isFilled
                              ? ModuleGColors.tintWarm
                              : AppColors.tintLavender,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: role.isFilled
                                ? ModuleGColors.border
                                : const Color(0xFFD5C6FA),
                          ),
                        ),
                        child: Text(
                          role.isFilled
                              ? '${role.roleTitle} · Filled'
                              : '${role.roleTitle} · ${role.openSlots} open',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: role.isFilled
                                ? ModuleGColors.textMuted
                                : ModuleGColors.ink,
                          ),
                        ),
                      ),
                    if (request.roles.length > 3)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: ModuleGColors.tintWarm,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '+${request.roles.length - 3} roles',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.textSecondary,
                          ),
                        ),
                      ),
                  ],
                ),
              ],

              // Vibe Tags
              if (!compact && request.vibeTags.isNotEmpty) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    for (final tag in request.vibeTags.take(4))
                      Text(
                        '#$tag',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: ModuleGColors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ],

              const SizedBox(height: 12),

              // Bottom Metadata + Action Button (responsive for 320dp+)
              LayoutBuilder(
                builder: (context, constraints) {
                  final slotsLine = openSlots > 0
                      ? '$openSlots open slot${openSlots == 1 ? '' : 's'}'
                      : 'All slots filled';
                  final interestLine =
                      '${request.interestCount} interest${request.interestCount == 1 ? '' : 's'}';
                  final metadata = Text(
                    '$slotsLine · $interestLine',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: ModuleGColors.textSecondary,
                    ),
                  );
                  final actionBtn = ModuleGPillButton(
                    label: actionLabel,
                    style: actionStyle,
                    compact: true,
                    fullWidth: constraints.maxWidth < 290,
                    onPressed: onTapAction ?? onTapCard,
                  );

                  if (constraints.maxWidth < 290) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        metadata,
                        const SizedBox(height: 8),
                        actionBtn,
                      ],
                    );
                  }
                  return Row(
                    children: [
                      Expanded(child: metadata),
                      const SizedBox(width: 8),
                      ConstrainedBox(
                        constraints: BoxConstraints(
                          maxWidth: constraints.maxWidth * 0.56,
                        ),
                        child: actionBtn,
                      ),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
