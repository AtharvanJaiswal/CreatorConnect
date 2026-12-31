import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../chat/presentation/bottom_sheets/dlg_send_message_request_sheet.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';
import 'create_project_sheet.dart';
import 'g10_project_workspace_screen.dart';

/// G09: Brand Applicant Proposal Detail, Profile Navigation, Shortlist, Select & Reject.
class G09ApplicantDetailScreen extends ConsumerStatefulWidget {
  final String assignmentId;
  final String applicationId;
  final ModuleGApplicationEntity? initialApplication;
  final AssignmentEntity? initialAssignment;

  const G09ApplicantDetailScreen({
    super.key,
    required this.assignmentId,
    required this.applicationId,
    this.initialApplication,
    this.initialAssignment,
  });

  @override
  ConsumerState<G09ApplicantDetailScreen> createState() =>
      _G09ApplicantDetailScreenState();
}

class _G09ApplicantDetailScreenState
    extends ConsumerState<G09ApplicantDetailScreen> {
  bool _acting = false;

  ModuleGTagTone _statusTone(ModuleGApplicationStatus status) {
    return switch (status) {
      ModuleGApplicationStatus.shortlisted => ModuleGTagTone.yellow,
      ModuleGApplicationStatus.accepted => ModuleGTagTone.mint,
      ModuleGApplicationStatus.rejected => ModuleGTagTone.red,
      ModuleGApplicationStatus.withdrawn => ModuleGTagTone.gray,
      _ => ModuleGTagTone.dark,
    };
  }

  Future<void> _shortlist(ModuleGApplicationEntity app) async {
    if (_acting) return;
    setState(() => _acting = true);
    try {
      await ref
          .read(assignmentApplicantsProvider(widget.assignmentId).notifier)
          .shortlist(app.id);
      ref.invalidate(assignmentDetailProvider(widget.assignmentId));
      ref.invalidate(brandMyBriefsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Applicant moved to Shortlisted.'),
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
                operation: 'module_g.shortlistApplicant',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _acting = false);
    }
  }

  Future<void> _reject(
    ModuleGApplicationEntity app,
    String creatorName,
  ) async {
    if (_acting) return;
    final reason = await ModuleGDialogs.showRejectApplicant(
      context,
      creatorName: creatorName,
    );
    if (reason == null || !mounted) return;

    setState(() => _acting = true);
    try {
      await ref
          .read(assignmentApplicantsProvider(widget.assignmentId).notifier)
          .reject(app.id, reason: reason.isEmpty ? null : reason);
      ref.invalidate(assignmentDetailProvider(widget.assignmentId));
      ref.invalidate(brandMyBriefsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Applicant rejected.'),
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.rejectApplicant',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _acting = false);
    }
  }

  Future<void> _selectCreator(
    ModuleGApplicationEntity app,
    AssignmentEntity assignment,
    String creatorName,
  ) async {
    if (_acting) return;
    final needsAutoShortlist =
        app.status == ModuleGApplicationStatus.submitted ||
            app.status == ModuleGApplicationStatus.underReview;

    final confirm = await ModuleGDialogs.showSelectCreator(
      context,
      creatorName: creatorName,
      quotedAmount: app.proposedRateFormatted,
      needsAutoShortlist: needsAutoShortlist,
    );
    if (!confirm || !mounted) return;

    setState(() => _acting = true);
    final ds = ref.read(moduleGRemoteDataSourceProvider);

    try {
      var targetApp = app;
      if (needsAutoShortlist) {
        targetApp = await ds.updateApplicationStatus(
          app.id,
          status: 'SHORTLISTED',
          reason: 'SHORTLISTED_FOR_SELECTION',
        );
      }

      if (targetApp.status != ModuleGApplicationStatus.accepted) {
        targetApp = await ds.acceptApplication(
          assignmentId: assignment.id,
          applicationId: targetApp.id,
          expectedAssignmentVersion: assignment.version,
          expectedApplicationVersion: targetApp.version,
        );
      }

      ref.invalidate(assignmentDetailProvider(assignment.id));
      ref.invalidate(brandMyBriefsProvider);
      ref.invalidate(assignmentApplicantsProvider(assignment.id));
      ref.invalidate(myProjectsProvider);
      ref.invalidate(moduleGMyApplicationsProvider);

      // Check if project already exists for this accepted application before prompting creation.
      final existingProjects = await ds.listProjects(role: 'client');
      ModuleGProjectEntity? existingProject;
      for (final p in existingProjects) {
        if (p.applicationId == targetApp.id) {
          existingProject = p;
          break;
        }
      }

      if (!mounted) return;
      final project = existingProject ??
          await CreateProjectSheet.show(
            context,
            assignment: assignment,
            application: targetApp,
          );

      if (!mounted) return;
      setState(() => _acting = false);

      if (project != null) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute<void>(
            builder: (_) => G10ProjectWorkspaceScreen(
              projectId: project.id,
              initialProject: project,
            ),
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _acting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(
              e,
              operation: 'module_g.selectApplicant',
            ),
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthorizedAssignmentGuard(
      assignmentId: widget.assignmentId,
      initialAssignment: widget.initialAssignment,
      builder: (verifiedAssignment, _) => _buildAuthorizedBody(
        context,
        verifiedAssignment,
      ),
    );
  }

  Widget _buildAuthorizedBody(
    BuildContext context,
    AssignmentEntity assignment,
  ) {
    final applicantsState = ref.watch(
      assignmentApplicantsProvider(widget.assignmentId),
    );
    if (applicantsState.isForbidden) {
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

    ModuleGApplicationEntity? app = widget.initialApplication;
    for (final candidate in applicantsState.applicants) {
      if (candidate.id == widget.applicationId) {
        app = candidate;
        break;
      }
    }
    final AssignmentEntity resolvedAssignment = assignment;

    if (app == null) {
      return Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              const ModuleGAppBar(
                leadingText: 'Proposal',
                italicAccent: 'Detail',
              ),
              Expanded(
                child: applicantsState.isLoading
                    ? const ModuleGLoadingSkeleton(count: 2)
                    : ModuleGErrorState(
                        message: 'Applicant proposal unavailable.',
                        onRetry: () => ref
                            .read(
                              assignmentApplicantsProvider(widget.assignmentId)
                                  .notifier,
                            )
                            .load(),
                      ),
              ),
            ],
          ),
        ),
      );
    }

    final resolvedApp = app;
    final profile = resolvedApp.applicantProfile;
    final creatorName = profile?.displayName ?? 'Creator Applicant';
    final hasHiredCreator = applicantsState.hasHiredCreator;
    final isBriefOpen =
        resolvedAssignment.status == ModuleGAssignmentStatus.published;
    final canHireApplicant = !hasHiredCreator &&
        isBriefOpen &&
        (resolvedApp.status == ModuleGApplicationStatus.shortlisted ||
            resolvedApp.status == ModuleGApplicationStatus.submitted ||
            resolvedApp.status == ModuleGApplicationStatus.underReview);
    final isAccepted = resolvedApp.status == ModuleGApplicationStatus.accepted;
    final canSelectOrOpen = isAccepted || canHireApplicant;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Proposal',
              italicAccent: 'Detail',
              actions: [
                if (resolvedApp.status.canReject && !hasHiredCreator && isBriefOpen)
                  TextButton(
                    onPressed:
                        _acting ? null : () => _reject(resolvedApp, creatorName),
                    child: const Text(
                      'Reject',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: ModuleGColors.error,
                      ),
                    ),
                  ),
              ],
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                children: [
                  if (!isAccepted && (hasHiredCreator || !isBriefOpen))
                    ModuleGCard(
                      highlight: true,
                      child: Row(
                        children: [
                          const Icon(
                            Icons.info_outline_rounded,
                            size: 18,
                            color: ModuleGColors.warning,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              hasHiredCreator
                                  ? 'A creator has already been selected for this assignment. Selection actions are locked.'
                                  : 'This assignment is no longer accepting selections (${resolvedAssignment.status.label}).',
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: ModuleGColors.ink,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  // Profile Summary Card
                  ModuleGCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            CreatorAvatarImage(
                              imageUrl: profile?.avatarUrl ?? '',
                              name: creatorName,
                              size: 46,
                              borderRadius: 23,
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          creatorName,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 16,
                                            fontWeight: FontWeight.w900,
                                          ),
                                        ),
                                      ),
                                      if (profile?.isVerified == true) ...[
                                        const SizedBox(width: 5),
                                        const ModuleGVerifiedBadge(),
                                      ],
                                    ],
                                  ),
                                  Text(
                                    [
                                      if ((profile?.city ?? '').isNotEmpty)
                                        profile!.city!,
                                      if (profile?.averageRating != null)
                                        '★ ${profile!.averageRating!.toStringAsFixed(1)} (${profile.totalReviews} reviews)'
                                      else
                                        'No public reviews yet',
                                    ].join(' · '),
                                    style: ModuleGTypography.metadata(),
                                  ),
                                ],
                              ),
                            ),
                            ModuleGTag(
                              label: resolvedApp.status.label,
                              tone: _statusTone(resolvedApp.status),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        ModuleGPillButton(
                          label: 'View Profile & Portfolio →',
                          style: ModuleGButtonStyle.outline,
                          compact: true,
                          fullWidth: true,
                          onPressed: () {
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => D09CreatorPublicProfileScreen(
                                  profileId: resolvedApp.applicantId,
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  ),

                  // Quoted Rate highlight card
                  ModuleGCard(
                    highlight: true,
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'QUOTED RATE',
                                style: ModuleGTypography.sectionLabel(),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                resolvedApp.proposedRateFormatted,
                                style: const TextStyle(
                                  fontSize: 21,
                                  fontWeight: FontWeight.w900,
                                  color: ModuleGColors.ink,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (resolvedApp.durationDays != null)
                          ModuleGTag(
                            label: '${resolvedApp.durationDays}d Turnaround',
                            tone: ModuleGTagTone.dark,
                          ),
                      ],
                    ),
                  ),

                  Text(
                    'PROPOSAL MESSAGE',
                    style: ModuleGTypography.sectionLabel(),
                  ),
                  const SizedBox(height: 6),
                  ModuleGCard(
                    child: Text(
                      resolvedApp.coverLetter,
                      style: ModuleGTypography.body().copyWith(
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),

                  if (profile != null && profile.portfolioItems.isNotEmpty) ...[
                    Text(
                      'PUBLIC CREATOR PORTFOLIO (${profile.portfolioItems.length})',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    ...profile.portfolioItems.take(4).map(
                      (item) => ModuleGCard(
                        padding: const EdgeInsets.all(11),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.collections_bookmark_outlined,
                              size: 18,
                              color: ModuleGColors.ink,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                (item['title'] ?? 'Portfolio Work').toString(),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                border: Border(
                  top: BorderSide(color: ModuleGColors.divider, width: 1.5),
                ),
              ),
              child: Row(
                children: [
                  if (resolvedApp.status.canShortlist &&
                      !hasHiredCreator &&
                      isBriefOpen) ...[
                    ModuleGPillButton(
                      label: 'Shortlist',
                      style: ModuleGButtonStyle.outline,
                      compact: true,
                      onPressed: _acting ? null : () => _shortlist(resolvedApp),
                    ),
                    const SizedBox(width: 8),
                  ],
                  ModuleGPillButton(
                    label: 'Chat',
                    style: ModuleGButtonStyle.outline,
                    compact: true,
                    onPressed: () {
                      DlgSendMessageRequestSheet.show(
                        context,
                        recipientId: resolvedApp.applicantId,
                        recipientName: creatorName,
                        recipientAvatar: profile?.avatarUrl,
                        isVerified: profile?.isVerified ?? false,
                      );
                    },
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: ModuleGPillButton(
                      label: isAccepted
                          ? 'Open Project →'
                          : (!canHireApplicant
                              ? (resolvedApp.status ==
                                          ModuleGApplicationStatus.rejected ||
                                      resolvedApp.status ==
                                          ModuleGApplicationStatus.withdrawn
                                  ? resolvedApp.status.label
                                  : 'Already Filled')
                              : 'Select & Start →'),
                      style: ModuleGButtonStyle.primary,
                      isLoading: _acting,
                      onPressed: (canSelectOrOpen && !_acting)
                          ? () => _selectCreator(
                                resolvedApp,
                                resolvedAssignment,
                                creatorName,
                              )
                          : null,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
