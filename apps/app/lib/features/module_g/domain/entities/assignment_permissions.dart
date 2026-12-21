import 'package:flutter/foundation.dart';
import 'module_g_entities.dart';

enum AssignmentOwnershipStatus {
  loading,
  owned,
  notOwned,
  unknown,
}

/// Centralized, fail-closed permission model for Assignment, Application,
/// Hiring, Project, and Milestone actions.
///
/// Frontend permissions enforce clean role separation and UI safety; the
/// backend remains authoritative for security enforcement.
@immutable
class AssignmentPermissions {
  final AssignmentOwnershipStatus ownershipStatus;
  final bool isAuthenticated;
  final bool canViewPublicBrief;
  final bool canManageBrief;
  final bool canEditBrief;
  final bool canPublishDraft;
  final bool canCloseBrief;
  final bool canCancelBrief;
  final bool canViewApplicants;
  final bool canApply;
  final bool canViewOwnApplication;
  final bool canWithdrawOwnApplication;
  final bool canReviewApplicant;
  final bool canAcceptApplicant;
  final bool canCreateProject;
  final bool canManageMilestones;

  const AssignmentPermissions({
    required this.ownershipStatus,
    required this.isAuthenticated,
    required this.canViewPublicBrief,
    required this.canManageBrief,
    required this.canEditBrief,
    required this.canPublishDraft,
    required this.canCloseBrief,
    required this.canCancelBrief,
    required this.canViewApplicants,
    required this.canApply,
    required this.canViewOwnApplication,
    required this.canWithdrawOwnApplication,
    required this.canReviewApplicant,
    required this.canAcceptApplicant,
    required this.canCreateProject,
    required this.canManageMilestones,
  });

  bool get isLoading => ownershipStatus == AssignmentOwnershipStatus.loading;
  bool get isOwner => ownershipStatus == AssignmentOwnershipStatus.owned;

  static AssignmentPermissions evaluate({
    required bool isAuthLoading,
    required UserRoleContext? roleContext,
    required AssignmentEntity? assignment,
    Set<String>? serverOwnedAssignmentIds,
    ModuleGApplicationEntity? existingApplication,
    ModuleGProjectEntity? project,
  }) {
    if (isAuthLoading) {
      return const AssignmentPermissions(
        ownershipStatus: AssignmentOwnershipStatus.loading,
        isAuthenticated: false,
        canViewPublicBrief: false,
        canManageBrief: false,
        canEditBrief: false,
        canPublishDraft: false,
        canCloseBrief: false,
        canCancelBrief: false,
        canViewApplicants: false,
        canApply: false,
        canViewOwnApplication: false,
        canWithdrawOwnApplication: false,
        canReviewApplicant: false,
        canAcceptApplicant: false,
        canCreateProject: false,
        canManageMilestones: false,
      );
    }

    final hasUser = roleContext != null && roleContext.userId.isNotEmpty;
    if (!hasUser || assignment == null) {
      final canPublicRead = assignment != null &&
          assignment.status != ModuleGAssignmentStatus.draft;
      return AssignmentPermissions(
        ownershipStatus: hasUser
            ? AssignmentOwnershipStatus.unknown
            : AssignmentOwnershipStatus.notOwned,
        isAuthenticated: hasUser,
        canViewPublicBrief: canPublicRead,
        canManageBrief: false,
        canEditBrief: false,
        canPublishDraft: false,
        canCloseBrief: false,
        canCancelBrief: false,
        canViewApplicants: false,
        canApply: false,
        canViewOwnApplication: false,
        canWithdrawOwnApplication: false,
        canReviewApplicant: false,
        canAcceptApplicant: false,
        canCreateProject: false,
        canManageMilestones: false,
      );
    }

    // Authoritative ownership check:
    // Must belong to authenticated user's verified Brand profile OR appear in
    // server-returned /api/v1/assignments/mine, AND if brand.ownerUserId is
    // present it must equal roleContext.userId.
    bool isOwner = false;
    if (roleContext.hasBrandRole) {
      final brandOwnerUserId = assignment.brand?.ownerUserId;
      if (brandOwnerUserId != null && brandOwnerUserId.isNotEmpty) {
        isOwner = brandOwnerUserId == roleContext.userId;
      } else {
        final verifiedProfileId = roleContext.brandProfileId;
        final matchesProfileId = verifiedProfileId != null &&
            verifiedProfileId.isNotEmpty &&
            assignment.brandId.isNotEmpty &&
            assignment.brandId == verifiedProfileId;
        final matchesOwnedList = serverOwnedAssignmentIds != null &&
            serverOwnedAssignmentIds.contains(assignment.id);
        isOwner = matchesProfileId || matchesOwnedList;
      }
    }

    final ownershipStatus = isOwner
        ? AssignmentOwnershipStatus.owned
        : AssignmentOwnershipStatus.notOwned;

    final isDraft = assignment.status == ModuleGAssignmentStatus.draft;
    final canViewPublic = !isDraft || isOwner;

    // Owner capabilities strictly scoped by backend lifecycle statuses.
    final canEdit = isOwner &&
        assignment.status != ModuleGAssignmentStatus.closed &&
        assignment.status != ModuleGAssignmentStatus.completed;
    final canPublish = isOwner && assignment.status == ModuleGAssignmentStatus.draft;
    final canClose =
        isOwner && assignment.status != ModuleGAssignmentStatus.closed;
    final canReviewAndAccept = isOwner &&
        assignment.status == ModuleGAssignmentStatus.published;
    final canAcceptNow = canReviewAndAccept && !assignment.isExpired;

    // Application capabilities scoped to eligible CREATOR / PROFESSIONAL non-owners.
    final ownApp = existingApplication != null &&
            existingApplication.applicantId == roleContext.userId &&
            existingApplication.status != ModuleGApplicationStatus.withdrawn
        ? existingApplication
        : null;
    final canViewOwn = ownApp != null;
    final canWithdrawOwn = ownApp != null && ownApp.status.canWithdraw;
    final canSubmitApplication = !isOwner &&
        roleContext.canApplyToAssignments &&
        assignment.isOpenForApplications &&
        ownApp == null;

    final isProjectClient = project != null
        ? project.clientId == roleContext.userId
        : isOwner;

    return AssignmentPermissions(
      ownershipStatus: ownershipStatus,
      isAuthenticated: true,
      canViewPublicBrief: canViewPublic,
      canManageBrief: isOwner,
      canEditBrief: canEdit,
      canPublishDraft: canPublish,
      canCloseBrief: canClose,
      canCancelBrief: isOwner,
      canViewApplicants: isOwner,
      canApply: canSubmitApplication,
      canViewOwnApplication: canViewOwn,
      canWithdrawOwnApplication: canWithdrawOwn,
      canReviewApplicant: canReviewAndAccept,
      canAcceptApplicant: canAcceptNow,
      canCreateProject: isOwner,
      canManageMilestones: isOwner && isProjectClient,
    );
  }
}
