import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/features/campaigns/domain/entities/campaign_entities.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_local_datasource.dart';
import 'package:creatorconnect/features/module_g/domain/entities/assignment_permissions.dart';
import 'package:creatorconnect/features/module_g/domain/entities/module_g_entities.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g05_create_brief_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/theme/module_g_theme.dart';

void main() {
  group('Module G Unit Tests — Money, Dates, Status & Role Rules', () {
    test('Minor-unit conversion converts INR rupees to paise accurately without double-scaling', () {
      expect(ModuleGMoney.rupeesToMinorUnits(15000), 1500000);
      expect(ModuleGMoney.minorUnitsToRupeesInt(1500000), 15000);
      expect(ModuleGMoney.formatMinorUnits(1500000), '₹15,000');
      expect(ModuleGMoney.formatMinorUnits(0), '₹0');
      expect(
        ModuleGMoney.formatBudget(
          minMinor: 1000000,
          maxMinor: 2500000,
          budgetType: 'RANGE',
        ),
        '₹10,000 – ₹25,000',
      );
      expect(
        ModuleGMoney.formatBudget(
          minMinor: 1200000,
          maxMinor: 1200000,
          budgetType: 'FIXED',
        ),
        '₹12,000',
      );
      expect(
        ModuleGMoney.formatBudget(
          minMinor: 150000,
          maxMinor: 250000,
          budgetType: 'HOURLY',
        ),
        '₹1,500 – ₹2,500 / hr',
      );
    });

    test('ModuleGDates.deadlineBadge computes expired, urgent, and normal states accurately', () {
      final now = DateTime.utc(2026, 6, 10, 12, 0);

      final expired = ModuleGDates.deadlineBadge(
        now.subtract(const Duration(minutes: 30)),
        now: now,
      );
      expect(expired.isExpired, isTrue);
      expect(expired.isUrgent, isTrue);
      expect(expired.label, 'Expired');

      final hoursLeft = ModuleGDates.deadlineBadge(
        now.add(const Duration(hours: 6)),
        now: now,
      );
      expect(hoursLeft.isExpired, isFalse);
      expect(hoursLeft.isUrgent, isTrue);
      expect(hoursLeft.label, '6h left');

      final twoDaysLeft = ModuleGDates.deadlineBadge(
        now.add(const Duration(days: 2, hours: 1)),
        now: now,
      );
      expect(twoDaysLeft.isExpired, isFalse);
      expect(twoDaysLeft.isUrgent, isTrue);
      expect(twoDaysLeft.label, '2 days left');

      final tenDaysLeft = ModuleGDates.deadlineBadge(
        now.add(const Duration(days: 10)),
        now: now,
      );
      expect(tenDaysLeft.isExpired, isFalse);
      expect(tenDaysLeft.isUrgent, isFalse);
      expect(tenDaysLeft.label, '10 days left');
    });

    test('AssignmentEntity.fromJson parses nullable optional fields safely', () {
      final json = {
        'id': 'asg-100',
        'brandId': 'brd-1',
        'title': 'Monsoon Activewear Reels',
        'description': 'Deliver 2 crisp reels highlighting waterproof comfort.',
        'budgetType': 'RANGE',
        'budgetMin': 1000000,
        'budgetMax': 2000000,
        'currency': 'inr',
        'deadline': '2030-01-15T18:00:00.000Z',
        'isRemote': true,
        'location': 'Mumbai',
        'status': 'PUBLISHED',
        'version': 3,
        'requirements': [
          {'id': 'req-1', 'title': '2x Instagram Reels', 'isMandatory': true},
        ],
      };

      final entity = AssignmentEntity.fromJson(json);
      expect(entity.id, 'asg-100');
      expect(entity.currency, 'INR');
      expect(entity.budgetFormatted, '₹10,000 – ₹20,000');
      expect(entity.locationLabel, 'Mumbai · Remote');
      expect(entity.brand, isNull);
      expect(entity.applicantsCount, isNull);
      expect(entity.requirements.length, 1);
      expect(entity.isOpenForApplications, isTrue);
    });

    test('AssignmentSearchFilter serializes query params with minor-unit budgets', () {
      const filter = AssignmentSearchFilter(
        query: 'skincare',
        categoryId: 'cat-beauty',
        budgetMinRupees: 5000,
        budgetMaxRupees: 15000,
        isRemote: false,
        location: 'Bengaluru',
      );
      final params = filter.toQueryParameters(cursor: 'cur-2', limit: 15);
      expect(params['q'], 'skincare');
      expect(params['categoryId'], 'cat-beauty');
      expect(params['budgetMin'], 500000);
      expect(params['budgetMax'], 1500000);
      expect(params['isRemote'], false);
      expect(params['location'], 'Bengaluru');
      expect(params['cursor'], 'cur-2');
      expect(params['limit'], 15);
      expect(filter.activeFilterCount, 4);
    });

    test('Role permissions strictly enforce backend rules for BRAND, CREATOR, PROFESSIONAL, PODCASTER', () {
      const brandCtx = UserRoleContext(
        userId: 'u-brand',
        roles: ['BRAND'],
        activeRole: 'BRAND',
        brandProfileId: 'bp-1',
        brandName: 'Acme Labs',
      );
      expect(brandCtx.canCreateBrandAssignment, isTrue);
      expect(brandCtx.canApplyToAssignments, isFalse);

      const brandWithoutProfile = UserRoleContext(
        userId: 'u-brand-empty',
        roles: ['BRAND'],
        activeRole: 'BRAND',
        brandProfileId: null,
      );
      expect(brandWithoutProfile.canCreateBrandAssignment, isFalse);

      const creatorCtx = UserRoleContext(
        userId: 'u-creator',
        roles: ['CREATOR'],
        activeRole: 'CREATOR',
      );
      expect(creatorCtx.canCreateBrandAssignment, isFalse);
      expect(creatorCtx.canApplyToAssignments, isTrue);

      const proCtx = UserRoleContext(
        userId: 'u-pro',
        roles: ['PROFESSIONAL'],
        activeRole: 'PROFESSIONAL',
      );
      expect(proCtx.canApplyToAssignments, isTrue);

      const podcasterOnlyCtx = UserRoleContext(
        userId: 'u-pod',
        roles: ['PODCASTER'],
        activeRole: 'PODCASTER',
      );
      expect(podcasterOnlyCtx.canCreateBrandAssignment, isFalse);
      expect(podcasterOnlyCtx.canApplyToAssignments, isFalse);
    });

    test('Application state machine enforces shortlist before accept', () {
      expect(ModuleGApplicationStatus.submitted.canShortlist, isTrue);
      expect(ModuleGApplicationStatus.submitted.canAccept, isFalse);
      expect(ModuleGApplicationStatus.shortlisted.canAccept, isTrue);
      expect(ModuleGApplicationStatus.accepted.canWithdraw, isFalse);
      expect(ModuleGApplicationStatus.shortlisted.canWithdraw, isTrue);
    });

    test('Project, Deliverable, Escrow, and Dispute entities parse cleanly', () {
      final project = ModuleGProjectEntity.fromJson({
        'id': 'prj-123',
        'assignmentId': 'asg-100',
        'applicationId': 'app-200',
        'clientId': 'u-brand',
        'talentId': 'u-creator',
        'title': 'Monsoon Activewear',
        'totalAmount': 2500000,
        'currency': 'INR',
        'status': 'SUBMITTED',
        'version': 2,
        'startedAt': '2026-06-01T10:00:00.000Z',
        'createdAt': '2026-06-01T10:00:00.000Z',
        'updatedAt': '2026-06-02T10:00:00.000Z',
        'deliverables': [
          {
            'id': 'del-1',
            'projectId': 'prj-123',
            'title': 'Reel #1',
            'amount': 2500000,
            'status': 'SUBMITTED',
            'version': 1,
            'createdAt': '2026-06-01T10:00:00.000Z',
            'updatedAt': '2026-06-02T10:00:00.000Z',
          },
        ],
      });
      expect(project.totalAmountFormatted, '₹25,000');
      expect(project.status.timelineStepIndex, 2);
      expect(project.deliverables.single.status, ModuleGDeliverableStatus.submitted);

      final escrow = EscrowBalanceEntity.fromJson({
        'projectId': 'prj-123',
        'balance': 2500000,
        'currency': 'INR',
      });
      expect(escrow.balanceFormatted, '₹25,000');

      final dispute = ModuleGDisputeEntity.fromJson({
        'id': 'abc123def456',
        'projectId': 'prj-123',
        'openedById': 'u-brand',
        'reason': 'DELIVERABLE_POOR_QUALITY',
        'description': 'Missing product close-up.',
        'status': 'UNDER_REVIEW',
        'version': 1,
      });
      expect(dispute.caseCode, 'DSP-DEF456');
      expect(dispute.reason, ModuleGDisputeReason.deliverablePoorQuality);
      expect(dispute.status.progressIndex, 1);
    });

    test('BrandBriefComposerData formats preview assignment & optional campaign terms explicitly', () {
      final composer = BrandBriefComposerData(
        title: 'Winter Knitwear Lookbook',
        categoryId: 'cat-fashion',
        categoryName: 'Fashion',
        requirements: const [
          AssignmentRequirementEntity(id: 'r1', title: '1x Reel', isMandatory: true),
        ],
        budgetType: ModuleGBudgetType.fixed,
        budgetMinRupees: 18000,
        budgetMaxRupees: 22000,
        deadline: DateTime.utc(2030, 5, 1),
        isRemote: true,
        location: 'Delhi',
        description: 'Detailed lookbook reel covering three winter knitwear outfits.',
        additionalTermsSummary: '• Usage Rights & Exclusivity: Organic Only',
      );
      expect(composer.fullDescriptionForApi, contains('[Additional Campaign Terms]'));
      final preview = composer.toPreviewAssignment(
        const UserRoleContext(
          userId: 'u-b',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
          brandName: 'Test Brand Co',
          isBrandVerified: true,
        ),
      );
      expect(preview.budgetMinMinor, 1800000);
      expect(preview.budgetMaxMinor, 1800000);
      expect(preview.brand?.companyName, 'Test Brand Co');
      expect(preview.brand?.isVerified, isTrue);
    });
  });

  group('Module G Security & Ownership Permission Tests', () {
    AssignmentEntity makeAssignment({
      String id = 'asg-a1',
      String brandId = 'bp-brand-a',
      String? ownerUserId,
      ModuleGAssignmentStatus status = ModuleGAssignmentStatus.published,
      DateTime? deadline,
    }) {
      final now = DateTime.now();
      return AssignmentEntity(
        id: id,
        brandId: brandId,
        title: 'Paid Skincare Campaign',
        description: 'Produce 1 vertical reel showcasing skincare serum.',
        budgetType: ModuleGBudgetType.fixed,
        budgetMinMinor: 1500000,
        budgetMaxMinor: 1500000,
        currency: 'INR',
        deadline: deadline ?? now.add(const Duration(days: 5)),
        isRemote: true,
        status: status,
        version: 1,
        createdAt: now,
        updatedAt: now,
        brand: AssignmentBrandSummary(
          brandId: brandId,
          ownerUserId: ownerUserId,
          companyName: 'Brand A Labs',
          isVerified: false,
        ),
      );
    }

    test('Brand A owns assignment via verified brandProfileId or serverOwnedIds; cannot apply to own brief', () {
      const brandA = UserRoleContext(
        userId: 'u-brand-a',
        roles: ['BRAND'],
        activeRole: 'BRAND',
        brandProfileId: 'bp-brand-a',
      );
      final brief = makeAssignment();

      final perms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: brandA,
        assignment: brief,
      );
      expect(perms.ownershipStatus, AssignmentOwnershipStatus.owned);
      expect(perms.canManageBrief, isTrue);
      expect(perms.canViewApplicants, isTrue);
      expect(perms.canEditBrief, isTrue);
      expect(perms.canApply, isFalse);

      // Even if brandProfileId wasn't hydrated yet, /assignments/mine list authorizes owner
      final permsViaMine = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: const UserRoleContext(
          userId: 'u-brand-a',
          roles: ['BRAND'],
        ),
        assignment: brief,
        serverOwnedAssignmentIds: const {'asg-a1'},
      );
      expect(permsViaMine.isOwner, isTrue);
      expect(permsViaMine.canManageBrief, isTrue);
    });

    test('Brand B cannot manage, edit, view applicants, or apply to Brand A assignment', () {
      const brandB = UserRoleContext(
        userId: 'u-brand-b',
        roles: ['BRAND'],
        activeRole: 'BRAND',
        brandProfileId: 'bp-brand-b',
      );
      final briefA = makeAssignment();

      final perms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: brandB,
        assignment: briefA,
        serverOwnedAssignmentIds: const {'asg-b1'},
      );
      expect(perms.ownershipStatus, AssignmentOwnershipStatus.notOwned);
      expect(perms.canViewPublicBrief, isTrue);
      expect(perms.canManageBrief, isFalse);
      expect(perms.canEditBrief, isFalse);
      expect(perms.canCloseBrief, isFalse);
      expect(perms.canViewApplicants, isFalse);
      expect(perms.canReviewApplicant, isFalse);
      expect(perms.canAcceptApplicant, isFalse);
      expect(perms.canCreateProject, isFalse);
      expect(perms.canManageMilestones, isFalse);
      expect(perms.canApply, isFalse);
    });

    test('Creator C and Professional E can apply to open published brief, never manage', () {
      const creatorC = UserRoleContext(
        userId: 'u-creator-c',
        roles: ['CREATOR'],
        activeRole: 'CREATOR',
      );
      const proE = UserRoleContext(
        userId: 'u-pro-e',
        roles: ['PROFESSIONAL'],
        activeRole: 'PROFESSIONAL',
      );
      final briefA = makeAssignment();

      final creatorPerms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: creatorC,
        assignment: briefA,
      );
      expect(creatorPerms.isOwner, isFalse);
      expect(creatorPerms.canManageBrief, isFalse);
      expect(creatorPerms.canViewApplicants, isFalse);
      expect(creatorPerms.canApply, isTrue);

      final proPerms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: proE,
        assignment: briefA,
      );
      expect(proPerms.isOwner, isFalse);
      expect(proPerms.canManageBrief, isFalse);
      expect(proPerms.canApply, isTrue);

      // Duplicate application blocks second Apply
      final existing = ModuleGApplicationEntity(
        id: 'app-c1',
        assignmentId: briefA.id,
        applicantId: 'u-creator-c',
        coverLetter: 'Already applied pitch',
        proposedRateMinor: 1500000,
        currency: 'INR',
        status: ModuleGApplicationStatus.submitted,
        version: 1,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );
      final afterApply = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: creatorC,
        assignment: briefA,
        existingApplication: existing,
      );
      expect(afterApply.canApply, isFalse);
      expect(afterApply.canViewOwnApplication, isTrue);
      expect(afterApply.canWithdrawOwnApplication, isTrue);
    });

    test('Multi-role Brand+Creator can manage own brief (cannot apply) and apply to foreign brief (cannot manage)', () {
      const multiRole = UserRoleContext(
        userId: 'u-multi',
        roles: ['BRAND', 'CREATOR'],
        activeRole: 'CREATOR',
        brandProfileId: 'bp-multi',
      );
      final ownBrief = makeAssignment(id: 'asg-own', brandId: 'bp-multi');
      final foreignBrief = makeAssignment(id: 'asg-other', brandId: 'bp-other');

      final ownPerms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: multiRole,
        assignment: ownBrief,
      );
      expect(ownPerms.canManageBrief, isTrue);
      expect(ownPerms.canApply, isFalse);

      final foreignPerms = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: multiRole,
        assignment: foreignBrief,
      );
      expect(foreignPerms.canManageBrief, isFalse);
      expect(foreignPerms.canViewApplicants, isFalse);
      expect(foreignPerms.canApply, isTrue);
    });

    test('Fail-closed on loading, unauthenticated, draft visibility, expired/closed, and ownerUserId mismatch', () {
      final brief = makeAssignment(ownerUserId: 'u-brand-a');

      final loading = AssignmentPermissions.evaluate(
        isAuthLoading: true,
        roleContext: null,
        assignment: brief,
      );
      expect(loading.isLoading, isTrue);
      expect(loading.canManageBrief, isFalse);
      expect(loading.canApply, isFalse);

      final draft = makeAssignment(status: ModuleGAssignmentStatus.draft);
      final unauthDraft = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: null,
        assignment: draft,
      );
      expect(unauthDraft.canViewPublicBrief, isFalse);
      expect(unauthDraft.canManageBrief, isFalse);

      final expired = makeAssignment(
        deadline: DateTime.now().subtract(const Duration(hours: 2)),
      );
      final creatorExpired = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: const UserRoleContext(userId: 'u-c', roles: ['CREATOR']),
        assignment: expired,
      );
      expect(creatorExpired.canApply, isFalse);

      // Even if a stale brandProfileId somehow matched, explicit ownerUserId mismatch rejects ownership
      final staleCollision = AssignmentPermissions.evaluate(
        isAuthLoading: false,
        roleContext: const UserRoleContext(
          userId: 'u-intruder',
          roles: ['BRAND'],
          brandProfileId: 'bp-brand-a',
        ),
        assignment: brief,
      );
      expect(staleCollision.isOwner, isFalse);
      expect(staleCollision.canManageBrief, isFalse);
    });

    test('CampaignBrief.fromJson omits fabricated defaults when fields are absent', () {
      final brief = CampaignBrief.fromJson({'id': 'b1', 'title': 'Minimal Brief'});
      expect(brief.isBrandVerified, isFalse);
      expect(brief.budgetMin, 0);
      expect(brief.budgetMax, 0);
      expect(brief.deliverableTypes, isEmpty);
      expect(brief.guidelines, isEmpty);
      expect(brief.targetApplicants, 0);
      expect(brief.location, isEmpty);
      expect(brief.createdAt, isEmpty);
    });

    test('ApplicationItem.fromJson omits fabricated defaults when fields are absent', () {
      final app = ApplicationItem.fromJson({'id': 'a1', 'assignmentId': 'b1'});
      expect(app.isVerified, isFalse);
      expect(app.rating, 0.0);
      expect(app.matchScore, 0);
      expect(app.proposedRate, 0);
      expect(app.deliverablesEstimatedDays, 0);
      expect(app.applicantHandle, isEmpty);
      expect(app.submittedAt, isEmpty);
    });

    test('ModuleGLocalDataSource isolates drafts & simulated receipts per userId and clears on logout', () async {
      SharedPreferences.setMockInitialValues({});
      final local = ModuleGLocalDataSource();

      await local.saveLocalBriefDraft({'title': 'Brand A Draft'}, userId: 'u-a');
      await local.saveSimulatedPaymentReceipt(
        'proj-1',
        {'id': 'int-1', 'status': 'SUCCEEDED', 'amount': 1500000},
        userId: 'u-a',
      );

      expect((await local.getLocalBriefDraft(userId: 'u-a'))?['title'], 'Brand A Draft');
      expect(await local.getLocalBriefDraft(userId: 'u-b'), isNull);
      expect(await local.getSimulatedPaymentReceipts('proj-1', userId: 'u-a'), hasLength(1));
      expect(await local.getSimulatedPaymentReceipts('proj-1', userId: 'u-b'), isEmpty);

      await local.clearAllSessionCaches();
      expect(await local.getLocalBriefDraft(userId: 'u-a'), isNull);
      expect(await local.getSimulatedPaymentReceipts('proj-1', userId: 'u-a'), isEmpty);
    });
  });
}
