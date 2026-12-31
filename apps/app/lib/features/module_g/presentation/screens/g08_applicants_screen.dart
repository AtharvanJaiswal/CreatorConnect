import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';
import 'g09_applicant_detail_screen.dart';

/// G08: Brand Applicants Pipeline with All / Shortlisted / New tabs + Sort.
class G08ApplicantsScreen extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity? assignment;

  const G08ApplicantsScreen({
    super.key,
    required this.assignmentId,
    this.assignment,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AuthorizedAssignmentGuard(
      assignmentId: assignmentId,
      initialAssignment: assignment,
      builder: (verifiedAssignment, _) => _AuthorizedApplicantsView(
        assignmentId: assignmentId,
        assignment: verifiedAssignment,
      ),
    );
  }
}

class _AuthorizedApplicantsView extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity assignment;

  const _AuthorizedApplicantsView({
    required this.assignmentId,
    required this.assignment,
  });

  Future<void> _openSortSheet(
    BuildContext context,
    WidgetRef ref,
    String currentSort,
  ) async {
    final chosen = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: ModuleGColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Sort Applicants', style: ModuleGTypography.cardTitle()),
              const SizedBox(height: 10),
              for (final opt in const [
                ('NEWEST', 'Newest first'),
                ('RATE_LOW', 'Lowest quoted rate'),
                ('RATING', 'Highest public rating'),
              ])
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    opt.$2,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  trailing: currentSort == opt.$1
                      ? const Icon(Icons.check_rounded, color: ModuleGColors.ink)
                      : null,
                  onTap: () => Navigator.pop(ctx, opt.$1),
                ),
            ],
          ),
        ),
      ),
    );
    if (chosen != null) {
      ref.read(assignmentApplicantsProvider(assignmentId).notifier).setSort(
            chosen,
          );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(assignmentApplicantsProvider(assignmentId));
    if (state.isForbidden) {
      return Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              const ModuleGAppBar(
                leadingText: 'Access',
                italicAccent: 'Denied',
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Center(
                    child: ModuleGEmptyState(
                      icon: Icons.lock_outline_rounded,
                      title: 'Access Denied',
                      subtitle: "You don't have access to manage this brief.",
                      actionLabel: 'Go Back',
                      onAction: () => Navigator.maybePop(context),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    final resolvedAssignment = assignment;

    final tabIndex = switch (state.tabFilter) {
      'APPLIED' || 'NEW' => 1,
      'SHORTLISTED' => 2,
      'SELECTED' => 3,
      'REJECTED' => 4,
      _ => 0,
    };

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Applicants',
              subtitle: resolvedAssignment.title,
              actions: [
                ModuleGIconButton(
                  icon: Icons.swap_vert_rounded,
                  tooltip: 'Sort applicants',
                  onPressed: () => _openSortSheet(context, ref, state.sortBy),
                ),
              ],
            ),
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final entry in [
                    ('ALL', 'All (${state.totalCount})'),
                    ('APPLIED', 'Applied (${state.appliedCount})'),
                    ('SHORTLISTED', 'Shortlisted (${state.shortlistedCount})'),
                    ('SELECTED', 'Selected (${state.acceptedCount})'),
                    ('REJECTED', 'Rejected (${state.rejectedCount})'),
                  ].asMap().entries) ...[
                    ModuleGChip(
                      label: entry.value.$2,
                      selected: tabIndex == entry.key,
                      onTap: () {
                        ref
                            .read(
                              assignmentApplicantsProvider(assignmentId)
                                  .notifier,
                            )
                            .setTab(entry.value.$1);
                      },
                    ),
                    const SizedBox(width: 6),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 10),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                onRefresh: () => ref
                    .read(assignmentApplicantsProvider(assignmentId).notifier)
                    .load(),
                child: _buildBody(context, ref, state, resolvedAssignment),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    WidgetRef ref,
    AssignmentApplicantsState state,
    AssignmentEntity? resolvedAssignment,
  ) {
    if (state.isLoading && state.applicants.isEmpty) {
      return const ModuleGLoadingSkeleton(count: 3);
    }
    if (state.errorMessage != null && state.applicants.isEmpty) {
      return ModuleGErrorState(
        message: state.errorMessage!,
        onRetry: () =>
            ref.read(assignmentApplicantsProvider(assignmentId).notifier).load(),
      );
    }

    final visible = state.visibleApplicants;
    if (visible.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          ModuleGEmptyState(
            icon: Icons.people_outline_rounded,
            title: state.applicants.isEmpty
                ? 'No applicants yet'
                : 'No matching applicants',
            subtitle: state.applicants.isEmpty
                ? 'Proposals submitted by eligible creators will appear here for shortlisting and selection.'
                : 'Switch tabs above to inspect other applicant statuses.',
          ),
        ],
      );
    }

    final hasHiredCreator = state.hasHiredCreator ||
        (resolvedAssignment != null &&
            resolvedAssignment.status != ModuleGAssignmentStatus.published);

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 24),
      itemCount: visible.length,
      itemBuilder: (context, index) {
        final app = visible[index];
        return _ApplicantCard(
          application: app,
          assignmentId: assignmentId,
          assignment: resolvedAssignment,
          hasHiredCreator: hasHiredCreator,
        );
      },
    );
  }
}

class _ApplicantCard extends ConsumerStatefulWidget {
  final ModuleGApplicationEntity application;
  final String assignmentId;
  final AssignmentEntity? assignment;
  final bool hasHiredCreator;

  const _ApplicantCard({
    required this.application,
    required this.assignmentId,
    this.assignment,
    this.hasHiredCreator = false,
  });

  @override
  ConsumerState<_ApplicantCard> createState() => _ApplicantCardState();
}

class _ApplicantCardState extends ConsumerState<_ApplicantCard> {
  bool _busy = false;

  ModuleGTagTone _statusTone(ModuleGApplicationStatus status) {
    return switch (status) {
      ModuleGApplicationStatus.shortlisted => ModuleGTagTone.yellow,
      ModuleGApplicationStatus.accepted => ModuleGTagTone.mint,
      ModuleGApplicationStatus.rejected => ModuleGTagTone.red,
      ModuleGApplicationStatus.withdrawn => ModuleGTagTone.gray,
      _ => ModuleGTagTone.dark,
    };
  }

  Future<void> _shortlist() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(assignmentApplicantsProvider(widget.assignmentId).notifier)
          .shortlist(widget.application.id);
      ref.invalidate(assignmentDetailProvider(widget.assignmentId));
      ref.invalidate(brandMyBriefsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Applicant shortlisted.'),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.shortlist',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = widget.application.applicantProfile;
    final name = profile?.displayName ?? 'Creator Applicant';
    final city = (profile?.city ?? '').trim();
    final rating = profile?.averageRating;
    final ratingText = rating != null
        ? '★ ${rating.toStringAsFixed(1)} (${profile?.totalReviews ?? 0})'
        : null;
    final metaParts = [
      if (city.isNotEmpty) city,
      if (ratingText != null) ratingText,
      if (widget.application.durationDays != null)
        '${widget.application.durationDays}d turnaround',
    ];

    return ModuleGCard(
      highlight: widget.application.status == ModuleGApplicationStatus.shortlisted,
      onTap: () {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => G09ApplicantDetailScreen(
              assignmentId: widget.assignmentId,
              applicationId: widget.application.id,
              initialApplication: widget.application,
              initialAssignment: widget.assignment,
            ),
          ),
        );
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CreatorAvatarImage(
                imageUrl: profile?.avatarUrl ?? '',
                name: name,
                size: 40,
                borderRadius: 20,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                              color: ModuleGColors.ink,
                            ),
                          ),
                        ),
                        if (profile?.isVerified == true) ...[
                          const SizedBox(width: 5),
                          const ModuleGVerifiedBadge(),
                        ],
                      ],
                    ),
                    if (metaParts.isNotEmpty)
                      Text(
                        metaParts.join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: ModuleGTypography.metadata(),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              ModuleGTag(
                label: widget.application.status.label,
                tone: _statusTone(widget.application.status),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            widget.application.coverLetter,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: ModuleGTypography.body().copyWith(fontSize: 13),
          ),
          const SizedBox(height: 10),
          const Divider(height: 1, color: ModuleGColors.divider),
          const SizedBox(height: 10),
          Row(
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    widget.application.proposedRateFormatted,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                      color: ModuleGColors.ink,
                    ),
                  ),
                  Text('Quoted rate', style: ModuleGTypography.metadata()),
                ],
              ),
              const Spacer(),
              if (widget.application.status.canShortlist &&
                  !widget.hasHiredCreator) ...[
                ModuleGPillButton(
                  label: 'Shortlist',
                  style: ModuleGButtonStyle.outline,
                  compact: true,
                  isLoading: _busy,
                  onPressed: _busy ? null : _shortlist,
                ),
                const SizedBox(width: 8),
              ],
              ModuleGPillButton(
                label: 'Inspect',
                style: ModuleGButtonStyle.dark,
                compact: true,
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => G09ApplicantDetailScreen(
                        assignmentId: widget.assignmentId,
                        applicationId: widget.application.id,
                        initialApplication: widget.application,
                        initialAssignment: widget.assignment,
                      ),
                    ),
                  );
                },
              ),
            ],
          ),
        ],
      ),
    );
  }
}
