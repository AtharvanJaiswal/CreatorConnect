import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/assignment_permissions.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g03b_apply_pitch_screen.dart';
import 'g04b_my_applications_screen.dart';
import 'g07_manage_assignment_screen.dart';
import 'g08_applicants_screen.dart';

/// G03: Role-Aware Assignment Details (Worker View vs Owner View derived from real auth/ownership).
class G03AssignmentDetailScreen extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity? initialAssignment;

  const G03AssignmentDetailScreen({
    super.key,
    required this.assignmentId,
    this.initialAssignment,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncAssignment = ref.watch(assignmentDetailProvider(assignmentId));
    final roleContextAsync = ref.watch(moduleGRoleContextProvider);
    final ownedIdsAsync = ref.watch(brandOwnedAssignmentIdsProvider);
    final myAppsState = ref.watch(moduleGMyApplicationsProvider);

    final assignment = asyncAssignment.valueOrNull ?? initialAssignment;
    final roleContext = roleContextAsync.valueOrNull;
    final ownedIds = ownedIdsAsync.valueOrNull;

    ModuleGApplicationEntity? existingApp;
    for (final app in myAppsState.items) {
      if (app.assignmentId == assignmentId &&
          app.status != ModuleGApplicationStatus.withdrawn) {
        existingApp = app;
        break;
      }
    }

    final isAuthLoading = roleContextAsync.isLoading ||
        (roleContext?.hasBrandRole == true && ownedIdsAsync.isLoading);

    final permissions = AssignmentPermissions.evaluate(
      isAuthLoading: isAuthLoading,
      roleContext: roleContext,
      assignment: assignment,
      serverOwnedAssignmentIds: ownedIds,
      existingApplication: existingApp,
    );

    final hideDraftFromViewer = assignment != null &&
        assignment.status == ModuleGAssignmentStatus.draft &&
        !permissions.isLoading &&
        !permissions.canViewPublicBrief;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Brief',
              italicAccent: 'Details',
              actions: [
                ModuleGIconButton(
                  icon: Icons.refresh_rounded,
                  tooltip: 'Refresh',
                  onPressed: () {
                    ref.invalidate(assignmentDetailProvider(assignmentId));
                    ref.read(moduleGMyApplicationsProvider.notifier).load();
                  },
                ),
              ],
            ),
            Expanded(
              child: hideDraftFromViewer
                  ? Padding(
                      padding: const EdgeInsets.all(16),
                      child: ModuleGEmptyState(
                        icon: Icons.lock_outline_rounded,
                        title: 'Brief Unavailable',
                        subtitle: 'This draft brief is private to its brand owner.',
                        actionLabel: 'Go Back',
                        onAction: () => Navigator.maybePop(context),
                      ),
                    )
                  : asyncAssignment.when(
                      loading: () => assignment != null
                          ? _buildContent(
                              context,
                              ref,
                              assignment,
                              roleContext,
                              existingApp,
                            )
                          : const ModuleGLoadingSkeleton(count: 3),
                      error: (err, _) => assignment != null
                          ? _buildContent(
                              context,
                              ref,
                              assignment,
                              roleContext,
                              existingApp,
                            )
                          : Padding(
                              padding: const EdgeInsets.all(16),
                              child: ModuleGErrorState(
                                message: AppErrorHandler.friendlyMessage(
                                  err,
                                  operation: 'module_g.assignmentDetail',
                                ),
                                onRetry: () => ref.invalidate(
                                  assignmentDetailProvider(assignmentId),
                                ),
                              ),
                            ),
                      data: (loaded) => _buildContent(
                        context,
                        ref,
                        loaded,
                        roleContext,
                        existingApp,
                      ),
                    ),
            ),
            if (assignment != null && !hideDraftFromViewer)
              _buildFooter(
                context,
                assignment: assignment,
                roleContext: roleContext,
                existingApp: existingApp,
                permissions: permissions,
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildContent(
    BuildContext context,
    WidgetRef ref,
    AssignmentEntity assignment,
    UserRoleContext? roleContext,
    ModuleGApplicationEntity? existingApp,
  ) {
    final brandName = (assignment.brand?.companyName ?? '').trim().isNotEmpty
        ? assignment.brand!.companyName!
        : 'Brand Partner';
    final brandAvatar = assignment.brand?.avatarUrl ?? '';
    final isVerified = assignment.brand?.isVerified ?? false;
    final badge = ModuleGDates.deadlineBadge(assignment.deadline);

    final metaParts = <String>[
      if (isVerified) 'Verified Brand' else 'Brand',
      assignment.locationLabel,
      if (assignment.applicantsCount != null)
        '${assignment.applicantsCount} applicants',
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Dark Hero Summary Card matching G03 HTML
          ModuleGDarkHeroCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                GestureDetector(
                  onTap: () => Navigator.pushNamed(
                    context,
                    '/profile/detail',
                    arguments: {'id': assignment.brandId, 'role': 'BRAND'},
                  ),
                  behavior: HitTestBehavior.opaque,
                  child: Row(
                    children: [
                      CreatorAvatarImage(
                        imageUrl: brandAvatar,
                        name: brandName,
                        size: 38,
                        borderRadius: 11,
                        backgroundColor: ModuleGColors.primary,
                        foregroundColor: ModuleGColors.ink,
                        singleInitial: true,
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
                                    brandName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w900,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                                if (isVerified) ...[
                                  const SizedBox(width: 5),
                                  const ModuleGVerifiedBadge(size: 14),
                                ],
                                const SizedBox(width: 4),
                                Icon(
                                  Icons.chevron_right_rounded,
                                  size: 16,
                                  color: Colors.white.withValues(alpha: 0.7),
                                ),
                              ],
                            ),
                            Text(
                              metaParts.join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFFBDB5AA),
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      const ModuleGTag(
                        label: 'Paid Brief',
                        tone: ModuleGTagTone.yellow,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                CopyableReferenceChip(
                  referenceCode: assignment.referenceCode,
                  onDark: true,
                ),
                const SizedBox(height: 8),
                Text(
                  assignment.title,
                  style: const TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w900,
                    height: 1.2,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.only(top: 12),
                  decoration: BoxDecoration(
                    border: Border(
                      top: BorderSide(
                        color: Colors.white.withValues(alpha: 0.14),
                      ),
                    ),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              assignment.budgetType == ModuleGBudgetType.fixed
                                  ? 'FIXED BUDGET'
                                  : (assignment.budgetType ==
                                          ModuleGBudgetType.hourly
                                      ? 'HOURLY RATE'
                                      : 'BUDGET RANGE'),
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 0.7,
                                color: Color(0xFFA89F94),
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              assignment.budgetFormatted,
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w900,
                                color: ModuleGColors.primary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          const Text(
                            'DEADLINE',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.7,
                              color: Color(0xFFA89F94),
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            ModuleGDates.formatShortDate(assignment.deadline),
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            badge.label,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: badge.isUrgent
                                  ? const Color(0xFFFF8E83)
                                  : const Color(0xFFBDB5AA),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Status / Already Applied Banner
          if (existingApp != null)
            ModuleGCard(
              highlight: true,
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  const Icon(
                    Icons.check_circle_rounded,
                    color: ModuleGColors.success,
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'You applied (${existingApp.status.label}) · Quote ${existingApp.proposedRateFormatted}',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                ],
              ),
            ),

          // Deliverables Required
          ModuleGCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'DELIVERABLES REQUIRED',
                  style: ModuleGTypography.sectionLabel(),
                ),
                const SizedBox(height: 10),
                if (assignment.requirements.isEmpty)
                  Text(
                    'No separate requirement rows specified — see brief details below.',
                    style: ModuleGTypography.body().copyWith(fontSize: 13),
                  )
                else
                  ...List.generate(assignment.requirements.length, (i) {
                    final req = assignment.requirements[i];
                    return Padding(
                      padding: EdgeInsets.only(
                        bottom: i == assignment.requirements.length - 1 ? 0 : 8,
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${i + 1}.',
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w900,
                              color: ModuleGColors.ink,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              req.title,
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: ModuleGColors.ink,
                              ),
                            ),
                          ),
                          if (req.isMandatory)
                            const ModuleGTag(
                              label: 'Required',
                              tone: ModuleGTagTone.gray,
                            ),
                        ],
                      ),
                    );
                  }),
              ],
            ),
          ),

          // Brief & Requirements
          ModuleGCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'BRIEF & REQUIREMENTS',
                  style: ModuleGTypography.sectionLabel(),
                ),
                const SizedBox(height: 8),
                Text(
                  assignment.description,
                  style: ModuleGTypography.body(),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    if (assignment.categoryName != null &&
                        assignment.categoryName!.isNotEmpty)
                      ModuleGTag(
                        label: assignment.categoryName!,
                        tone: ModuleGTagTone.gray,
                      ),
                    ModuleGTag(
                      label: assignment.isRemote ? 'Remote' : 'On-Site',
                      tone: ModuleGTagTone.gray,
                    ),
                    if (assignment.location != null &&
                        assignment.location!.trim().isNotEmpty)
                      ModuleGTag(
                        label: assignment.location!,
                        tone: ModuleGTagTone.gray,
                      ),
                    ModuleGTag(
                      label: 'Status: ${assignment.status.label}',
                      tone: assignment.status == ModuleGAssignmentStatus.published
                          ? ModuleGTagTone.mint
                          : ModuleGTagTone.gray,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFooter(
    BuildContext context, {
    required AssignmentEntity assignment,
    required UserRoleContext? roleContext,
    required ModuleGApplicationEntity? existingApp,
    required AssignmentPermissions permissions,
  }) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
      decoration: const BoxDecoration(
        color: ModuleGColors.surface,
        border: Border(top: BorderSide(color: ModuleGColors.divider)),
      ),
      child: _footerButtons(
        context,
        assignment: assignment,
        roleContext: roleContext,
        existingApp: existingApp,
        permissions: permissions,
      ),
    );
  }

  Widget _footerButtons(
    BuildContext context, {
    required AssignmentEntity assignment,
    required UserRoleContext? roleContext,
    required ModuleGApplicationEntity? existingApp,
    required AssignmentPermissions permissions,
  }) {
    // State D: Auth / ownership still loading -> neutral loading footer (never guess permissions)
    if (permissions.isLoading) {
      return const ModuleGPillButton(
        label: 'Checking eligibility…',
        style: ModuleGButtonStyle.outline,
        fullWidth: true,
        isLoading: true,
        onPressed: null,
      );
    }

    // State A: Verified Owner View Footer
    if (permissions.canManageBrief) {
      final countLabel = assignment.applicantsCount != null
          ? 'Applicants (${assignment.applicantsCount})'
          : 'Applicants';
      return Row(
        children: [
          if (permissions.canViewApplicants) ...[
            Expanded(
              child: ModuleGPillButton(
                label: countLabel,
                style: ModuleGButtonStyle.outline,
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => G08ApplicantsScreen(
                      assignmentId: assignment.id,
                      assignment: assignment,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
          ],
          Expanded(
            child: ModuleGPillButton(
              label: 'Manage Brief',
              style: ModuleGButtonStyle.dark,
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => G07ManageAssignmentScreen(
                    assignmentId: assignment.id,
                    initialAssignment: assignment,
                  ),
                ),
              ),
            ),
          ),
        ],
      );
    }

    // State B (applied): Already Applied
    if (permissions.canViewOwnApplication && existingApp != null) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Text(
                'Your Status: ',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: ModuleGColors.textSecondary,
                ),
              ),
              ModuleGTag(
                label: existingApp.status.label,
                tone: ModuleGTagTone.mint,
              ),
            ],
          ),
          const SizedBox(height: 8),
          ModuleGPillButton(
            label: 'View My Application →',
            style: ModuleGButtonStyle.dark,
            fullWidth: true,
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => const G04BMyApplicationsScreen(),
              ),
            ),
          ),
        ],
      );
    }

    // State E: Unauthenticated / ownership unknown
    if (!permissions.isAuthenticated) {
      return ModuleGPillButton(
        label: 'Sign in to Apply',
        style: ModuleGButtonStyle.outline,
        fullWidth: true,
        onPressed: () => Navigator.pushNamed(context, '/login'),
      );
    }

    // State F: Closed or Expired
    if (!assignment.isOpenForApplications) {
      return ModuleGPillButton(
        label: assignment.isExpired
            ? 'Application Deadline Passed'
            : 'Applications Closed',
        style: ModuleGButtonStyle.outline,
        fullWidth: true,
        onPressed: null,
      );
    }

    // State C: Other Brand or non-Creator/Pro role
    if (!permissions.canApply) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            roleContext?.hasPodcasterRole == true &&
                    roleContext?.hasBrandRole != true
                ? 'Podcaster-only accounts require a Creator or Professional role to apply to brand briefs.'
                : 'Switch to a Creator or Professional account to apply to paid briefs.',
            textAlign: TextAlign.center,
            style: ModuleGTypography.metadata(),
          ),
          const SizedBox(height: 8),
          const ModuleGPillButton(
            label: 'Public Brief View',
            style: ModuleGButtonStyle.outline,
            fullWidth: true,
            onPressed: null,
          ),
        ],
      );
    }

    return ModuleGPillButton(
      label: 'Apply to Brief →',
      fullWidth: true,
      onPressed: () => Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => G03BApplyPitchScreen(assignment: assignment),
        ),
      ),
    );
  }
}
