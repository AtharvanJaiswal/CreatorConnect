import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/entities/assignment_permissions.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../screens/g03_assignment_detail_screen.dart';
import '../theme/module_g_theme.dart';
import 'module_g_widgets.dart';

/// Fail-closed route/screen guard that resolves authenticated user ownership
/// before mounting any private assignment management, edit, or applicant list
/// child widget (preventing eager private API calls for unauthorized users).
class AuthorizedAssignmentGuard extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity? initialAssignment;
  final bool requireEditable;
  final Widget Function(
    AssignmentEntity assignment,
    AssignmentPermissions permissions,
  ) builder;

  const AuthorizedAssignmentGuard({
    super.key,
    required this.assignmentId,
    this.initialAssignment,
    this.requireEditable = false,
    required this.builder,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (assignmentId.trim().isEmpty) {
      return _AccessDeniedScaffold(
        title: 'Brief Not Found',
        message: 'Invalid or missing brief ID.',
        onBack: () => Navigator.maybePop(context),
      );
    }

    final roleAsync = ref.watch(moduleGRoleContextProvider);
    final assignmentAsync = ref.watch(assignmentDetailProvider(assignmentId));
    final ownedIdsAsync = ref.watch(brandOwnedAssignmentIdsProvider);

    // Wait for identity + brief resolution before deciding ownership (State D).
    if (roleAsync.isLoading ||
        (assignmentAsync.isLoading && initialAssignment == null) ||
        (roleAsync.valueOrNull?.hasBrandRole == true &&
            ownedIdsAsync.isLoading)) {
      return const Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              ModuleGAppBar(leadingText: 'Checking', italicAccent: 'Access'),
              Expanded(child: ModuleGLoadingSkeleton(count: 2)),
            ],
          ),
        ),
      );
    }

    if (roleAsync.hasError) {
      return _AccessDeniedScaffold(
        title: 'Session Check Required',
        message: 'Please sign in again to continue.',
        onBack: () => Navigator.maybePop(context),
      );
    }

    final assignment = assignmentAsync.valueOrNull ?? initialAssignment;
    if (assignmentAsync.hasError && assignment == null) {
      final err = assignmentAsync.error;
      final isDenied = err is DioException &&
          (err.response?.statusCode == 403 || err.response?.statusCode == 401);
      return _AccessDeniedScaffold(
        title: isDenied ? 'Access Denied' : 'Brief Unavailable',
        message: isDenied
            ? "You don't have access to manage this brief."
            : 'This brief is no longer available.',
        onBack: () => Navigator.maybePop(context),
      );
    }

    if (assignment == null) {
      return _AccessDeniedScaffold(
        title: 'Brief Unavailable',
        message: 'This brief is no longer available.',
        onBack: () => Navigator.maybePop(context),
      );
    }

    final perms = AssignmentPermissions.evaluate(
      isAuthLoading: false,
      roleContext: roleAsync.valueOrNull,
      assignment: assignment,
      serverOwnedAssignmentIds: ownedIdsAsync.valueOrNull,
    );

    final allowed =
        requireEditable ? perms.canEditBrief : perms.canManageBrief;

    if (!allowed) {
      return _AccessDeniedScaffold(
        title: 'Access Restricted',
        message: !perms.canManageBrief
            ? "You don't have access to manage this brief."
            : 'This brief cannot be edited in its current status.',
        publicAssignmentId: perms.canViewPublicBrief ? assignment.id : null,
        publicAssignment: perms.canViewPublicBrief ? assignment : null,
        onBack: () => Navigator.maybePop(context),
      );
    }

    return builder(assignment, perms);
  }
}

/// Fail-closed guard for Brand-only Paid Brief creation & Brand My Briefs hub.
class AuthorizedBrandWorkspaceGuard extends ConsumerWidget {
  final Widget Function(UserRoleContext roleContext) builder;

  const AuthorizedBrandWorkspaceGuard({
    super.key,
    required this.builder,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final roleAsync = ref.watch(moduleGRoleContextProvider);
    if (roleAsync.isLoading) {
      return const Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              ModuleGAppBar(leadingText: 'Brand', italicAccent: 'Workspace'),
              Expanded(child: ModuleGLoadingSkeleton(count: 2)),
            ],
          ),
        ),
      );
    }

    final roleContext = roleAsync.valueOrNull;
    if (roleContext == null || !roleContext.canCreateBrandAssignment) {
      return _AccessDeniedScaffold(
        title: 'Brand Account Required',
        message: roleContext?.hasBrandRole == true
            ? 'Complete your Brand Profile setup before posting or managing Paid Briefs.'
            : "You don't have permission to create or manage Brand Paid Briefs.",
        onBack: () => Navigator.maybePop(context),
      );
    }

    return builder(roleContext);
  }
}

class _AccessDeniedScaffold extends StatelessWidget {
  final String title;
  final String message;
  final String? publicAssignmentId;
  final AssignmentEntity? publicAssignment;
  final VoidCallback onBack;

  const _AccessDeniedScaffold({
    required this.title,
    required this.message,
    this.publicAssignmentId,
    this.publicAssignment,
    required this.onBack,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            const ModuleGAppBar(leadingText: 'Access', italicAccent: 'Notice'),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Center(
                  child: ModuleGCard(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: ModuleGColors.errorBg,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: ModuleGColors.dangerBorder,
                              width: 1.5,
                            ),
                          ),
                          child: const Icon(
                            Icons.lock_outline_rounded,
                            color: ModuleGColors.error,
                            size: 26,
                          ),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          title,
                          textAlign: TextAlign.center,
                          style: ModuleGTypography.cardTitle(),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          message,
                          textAlign: TextAlign.center,
                          style: ModuleGTypography.body(),
                        ),
                        const SizedBox(height: 18),
                        if (publicAssignmentId != null) ...[
                          ModuleGPillButton(
                            label: 'View Public Brief',
                            fullWidth: true,
                            onPressed: () {
                              Navigator.of(context).pushReplacement(
                                MaterialPageRoute<void>(
                                  builder: (_) => G03AssignmentDetailScreen(
                                    assignmentId: publicAssignmentId!,
                                    initialAssignment: publicAssignment,
                                  ),
                                ),
                              );
                            },
                          ),
                          const SizedBox(height: 8),
                        ],
                        ModuleGPillButton(
                          label: 'Go Back',
                          style: ModuleGButtonStyle.outline,
                          fullWidth: true,
                          onPressed: onBack,
                        ),
                      ],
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
}
