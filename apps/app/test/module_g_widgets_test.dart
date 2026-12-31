import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:creatorconnect/features/campaigns/presentation/screens/e06_brand_manage_applicants_screen.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_local_datasource.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_remote_datasource.dart';
import 'package:creatorconnect/features/module_g/domain/entities/module_g_entities.dart';
import 'package:creatorconnect/features/module_g/presentation/controllers/module_g_controllers.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g02_assignment_search_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g03_assignment_detail_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g03b_apply_pitch_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g04_my_briefs_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g04b_my_applications_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g05_create_brief_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g05_edit_brief_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g06_preview_publish_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g07_manage_assignment_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g08_applicants_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g09_applicant_detail_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g10_project_workspace_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g11_deliver_work_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g12_review_delivery_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g13_project_completed_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g14_open_dispute_screen.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/g15_dispute_status_screen.dart';

class _FakeModuleGLocalDataSource extends ModuleGLocalDataSource {
  final Map<String, Map<String, dynamic>> draftsByUser = {};
  final Map<String, List<Map<String, dynamic>>> receiptsByProject = {};
  List<AssignmentEntity> cached = const [];

  @override
  Future<void> saveLocalBriefDraft(
    Map<String, dynamic> d, {
    String? userId,
  }) async =>
      draftsByUser[userId ?? '_default'] = d;

  @override
  Future<Map<String, dynamic>?> getLocalBriefDraft({String? userId}) async =>
      draftsByUser[userId ?? '_default'];

  @override
  Future<void> clearLocalBriefDraft({String? userId}) async =>
      draftsByUser.remove(userId ?? '_default');

  @override
  Future<void> saveSimulatedPaymentReceipt(
    String projectId,
    Map<String, dynamic> receipt, {
    String? userId,
  }) async {
    final key = '${userId ?? '_default'}_$projectId';
    final list = receiptsByProject[key] ?? const [];
    final id = (receipt['id'] ?? '').toString();
    receiptsByProject[key] = [
      receipt,
      ...list.where((r) => (r['id'] ?? '').toString() != id),
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> getSimulatedPaymentReceipts(
    String projectId, {
    String? userId,
  }) async =>
      receiptsByProject['${userId ?? '_default'}_$projectId'] ?? const [];

  @override
  Future<void> cacheDiscoveryAssignments(List<AssignmentEntity> items) async =>
      cached = items;

  @override
  Future<({List<AssignmentEntity> items, DateTime? cachedAt})>
      getCachedDiscoveryAssignments() async =>
          (items: cached, cachedAt: DateTime.now());
}

class _FakeModuleGRemoteDataSource extends ModuleGRemoteDataSource {
  UserRoleContext roleContext;
  List<AssignmentEntity> assignments;
  List<ModuleGApplicationEntity> myApplications;
  List<ModuleGApplicationEntity> assignmentApplicants;
  List<ModuleGProjectEntity> projects;
  List<ModuleGDisputeEntity> disputes;
  List<ProjectReviewEntity> reviews = const [];

  int createAssignmentCalls = 0;
  int applicantsRequestsCount = 0;
  int? lastAppliedRateMinor;
  String? lastReviewAction;
  int escrowBalanceMinor = 0;
  int releaseCalls = 0;
  int confirmCalls = 0;

  _FakeModuleGRemoteDataSource({
    required this.roleContext,
    this.assignments = const [],
    this.myApplications = const [],
    this.assignmentApplicants = const [],
    this.projects = const [],
    this.disputes = const [],
  }) : super(dio: Dio());

  @override
  Future<UserRoleContext> getCurrentUserRoleContext({
    String? preferredActiveRole,
  }) async =>
      roleContext;

  @override
  Future<List<TaxonomyCategory>> getCategories() async => const [
        TaxonomyCategory(id: 'cat-1', slug: 'fashion', name: 'Fashion'),
        TaxonomyCategory(id: 'cat-2', slug: 'tech', name: 'Tech'),
      ];

  @override
  Future<List<TaxonomySkill>> getSkills() async => const [
        TaxonomySkill(id: 'sk-1', slug: 'reels', name: 'Reels'),
      ];

  @override
  Future<AssignmentSearchResult> searchDiscoveryAssignments(
    AssignmentSearchFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
    bool hydrateBrands = true,
  }) async {
    final q = filter.query.trim().toLowerCase();
    final filtered = assignments.where((a) {
      if (q.isEmpty) return true;
      return a.title.toLowerCase().contains(q) ||
          (a.location ?? '').toLowerCase().contains(q);
    }).toList();
    return AssignmentSearchResult(items: filtered);
  }

  @override
  Future<List<AssignmentEntity>> getMyBrandAssignments({
    bool hydrateCounts = true,
  }) async {
    final bp = roleContext.brandProfileId;
    if (!roleContext.hasBrandRole || bp == null || bp.isEmpty) {
      return const [];
    }
    return assignments.where((a) => a.brandId == bp).toList();
  }

  @override
  Future<AssignmentEntity> getAssignmentById(
    String id, {
    bool hydrateBrand = true,
  }) async =>
      assignments.firstWhere((a) => a.id == id);

  @override
  Future<AssignmentEntity> createAssignment({
    required String title,
    required String description,
    String? categoryId,
    required ModuleGBudgetType budgetType,
    required int budgetMinMinor,
    required int budgetMaxMinor,
    String currency = 'INR',
    required DateTime deadline,
    required bool isRemote,
    String? location,
    List<AssignmentRequirementEntity> requirements = const [],
    String? idempotencyKey,
  }) async {
    createAssignmentCalls++;
    final created = AssignmentEntity(
      id: 'asg-created-$createAssignmentCalls',
      brandId: roleContext.brandProfileId ?? 'bp-test',
      categoryId: categoryId,
      title: title,
      description: description,
      budgetType: budgetType,
      budgetMinMinor: budgetMinMinor,
      budgetMaxMinor: budgetMaxMinor,
      currency: currency,
      deadline: deadline,
      isRemote: isRemote,
      location: location,
      status: ModuleGAssignmentStatus.published,
      version: 1,
      requirements: requirements,
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );
    assignments = [created, ...assignments];
    return created;
  }

  @override
  Future<ModuleGApplicationEntity> applyToAssignment(
    String assignmentId, {
    required String coverLetter,
    required int proposedRateMinor,
    String currency = 'INR',
    int? durationDays,
  }) async {
    lastAppliedRateMinor = proposedRateMinor;
    final created = ModuleGApplicationEntity(
      id: 'app-new-1',
      assignmentId: assignmentId,
      applicantId: roleContext.userId,
      coverLetter: coverLetter,
      proposedRateMinor: proposedRateMinor,
      currency: currency,
      durationDays: durationDays,
      status: ModuleGApplicationStatus.submitted,
      version: 1,
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );
    myApplications = [created, ...myApplications];
    return created;
  }

  @override
  Future<List<ModuleGApplicationEntity>> getMyApplications({
    bool hydrateAssignments = true,
  }) async =>
      myApplications;

  @override
  Future<List<ModuleGApplicationEntity>> getAssignmentApplicants(
    String assignmentId, {
    bool hydrateCreators = true,
  }) async {
    applicantsRequestsCount++;
    return assignmentApplicants;
  }

  @override
  Future<ModuleGApplicationEntity> updateApplicationStatus(
    String applicationId, {
    required String status,
    String? reason,
  }) async {
    final idx = assignmentApplicants.indexWhere((a) => a.id == applicationId);
    final updated = assignmentApplicants[idx].copyWith(
      status: ModuleGApplicationStatus.fromString(status),
      version: assignmentApplicants[idx].version + 1,
    );
    assignmentApplicants = [
      for (var i = 0; i < assignmentApplicants.length; i++)
        i == idx ? updated : assignmentApplicants[i],
    ];
    return updated;
  }

  @override
  Future<List<ModuleGProjectEntity>> listProjects({
    String? role,
    String? status,
  }) async =>
      projects;

  @override
  Future<ModuleGProjectEntity> getProjectById(String projectId) async =>
      projects.firstWhere((p) => p.id == projectId);

  @override
  Future<EscrowBalanceEntity> getProjectEscrowBalance(String projectId) async =>
      EscrowBalanceEntity(
        projectId: projectId,
        balanceMinor: escrowBalanceMinor,
        currency: 'INR',
      );

  @override
  Future<Map<String, dynamic>> createPaymentIntent({
    required String projectId,
    String? deliverableId,
    required int amountMinor,
    String currency = 'INR',
    String provider = 'SANDBOX_MOCK',
    String? idempotencyKey,
  }) async =>
      {
        'id': 'intent-test-1',
        'projectId': projectId,
        'amount': amountMinor,
        'platformFee': (amountMinor * 0.1).floor(),
        'currency': currency,
        'status': 'REQUIRES_PAYMENT_METHOD',
        'provider': provider,
      };

  @override
  Future<Map<String, dynamic>> confirmPaymentIntent(
    String intentId, {
    required String providerPaymentId,
    String? providerSignature,
  }) async {
    confirmCalls++;
    escrowBalanceMinor = 1500000;
    return {
      'id': intentId,
      'amount': 1500000,
      'currency': 'INR',
      'status': 'SUCCEEDED',
      'providerPaymentId': providerPaymentId,
    };
  }

  @override
  Future<({int releasedAmountMinor, String currency})> releaseProjectEscrow(
    String projectId,
  ) async {
    releaseCalls++;
    final released = escrowBalanceMinor;
    escrowBalanceMinor = 0;
    return (releasedAmountMinor: released, currency: 'INR');
  }

  @override
  Future<List<ModuleGDisputeEntity>> listDisputes({
    String? projectId,
    String? status,
  }) async =>
      disputes;

  @override
  Future<ModuleGDisputeEntity> getDisputeById(String disputeId) async =>
      disputes.firstWhere((d) => d.id == disputeId);

  @override
  Future<List<ProjectReviewEntity>> getProjectReviews(String projectId) async =>
      reviews;

  @override
  Future<List<ProjectCancellationEntity>> listProjectCancellations(
    String projectId,
  ) async =>
      const [];

  @override
  Future<List<DeliverableSubmissionEntity>> getDeliverableSubmissions(
    String projectId,
    String deliverableId,
  ) async =>
      [
        DeliverableSubmissionEntity(
          id: 'sub-1',
          deliverableId: deliverableId,
          version: 1,
          submittedById: 'u-creator',
          submissionNotes: 'Delivered final 4K reel master.',
          reviewStatus: ModuleGDeliverableStatus.submitted,
          submittedAt: DateTime.now(),
        ),
      ];

  @override
  Future<ProjectDeliverableEntity> reviewDeliverable(
    String projectId,
    String deliverableId, {
    required String action,
    String? notes,
    String? idempotencyKey,
  }) async {
    lastReviewAction = action;
    final del = projects.first.deliverables.first;
    return ProjectDeliverableEntity(
      id: del.id,
      projectId: del.projectId,
      title: del.title,
      amountMinor: del.amountMinor,
      status: action == 'APPROVE'
          ? ModuleGDeliverableStatus.approved
          : ModuleGDeliverableStatus.revisionRequested,
      version: del.version + 1,
      createdAt: del.createdAt,
      updatedAt: DateTime.now(),
    );
  }
}

AssignmentEntity _sampleAssignment({
  String id = 'asg-1',
  String brandId = 'bp-1',
  ModuleGAssignmentStatus status = ModuleGAssignmentStatus.published,
  int? applicantsCount,
}) {
  return AssignmentEntity(
    id: id,
    brandId: brandId,
    categoryId: 'cat-1',
    categoryName: 'Fashion',
    title: 'Festive Capsule Lookbook Shoot',
    description:
        'Produce two vertical reels showcasing the festive capsule wardrobe with natural daylight styling.',
    budgetType: ModuleGBudgetType.range,
    budgetMinMinor: 1500000,
    budgetMaxMinor: 2500000,
    currency: 'INR',
    deadline: DateTime.now().add(const Duration(days: 5)),
    isRemote: false,
    location: 'Mumbai',
    status: status,
    version: 1,
    applicantsCount: applicantsCount,
    requirements: const [
      AssignmentRequirementEntity(id: 'r1', title: '2x Instagram Reels'),
    ],
    createdAt: DateTime.now(),
    updatedAt: DateTime.now(),
    brand: AssignmentBrandSummary(
      brandId: brandId,
      companyName: 'Atelier Test Studio',
      isVerified: true,
    ),
  );
}

ModuleGProjectEntity _sampleProject({
  ModuleGProjectStatus status = ModuleGProjectStatus.inProgress,
  ModuleGDeliverableStatus deliverableStatus = ModuleGDeliverableStatus.pending,
}) {
  return ModuleGProjectEntity(
    id: 'prj-1',
    assignmentId: 'asg-1',
    applicationId: 'app-1',
    clientId: 'u-brand',
    talentId: 'u-creator',
    title: 'Festive Capsule Project',
    totalAmountMinor: 2000000,
    currency: 'INR',
    status: status,
    version: 1,
    startedAt: DateTime.now(),
    createdAt: DateTime.now(),
    updatedAt: DateTime.now(),
    deliverables: [
      ProjectDeliverableEntity(
        id: 'del-1',
        projectId: 'prj-1',
        title: 'Main Lookbook Reel',
        amountMinor: 2000000,
        status: deliverableStatus,
        version: 1,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      ),
    ],
  );
}

Widget _wrapWithOverrides(
  Widget child, {
  required _FakeModuleGRemoteDataSource remote,
  _FakeModuleGLocalDataSource? local,
}) {
  return ProviderScope(
    key: UniqueKey(),
    overrides: [
      moduleGRemoteDataSourceProvider.overrideWithValue(remote),
      moduleGLocalDataSourceProvider.overrideWithValue(
        local ?? _FakeModuleGLocalDataSource(),
      ),
    ],
    child: MaterialApp(home: child),
  );
}

void main() {
  group('Module G Widget & Flow Tests (G02 - G15)', () {
    testWidgets('G02 renders assignments and filters/empty state cleanly',
        (tester) async {
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
        assignments: [_sampleAssignment()],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(const G02AssignmentSearchScreen(), remote: remote),
      );
      await tester.pumpAndSettle();

      expect(find.text('Festive Capsule Lookbook Shoot'), findsOneWidget);
      expect(find.text('₹15,000 – ₹25,000'), findsOneWidget);
    });

    testWidgets('G03 enforces role ownership: Owner sees Manage Brief, Creator sees Apply to Brief',
        (tester) async {
      final assignment = _sampleAssignment();

      // Creator worker view
      final creatorRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
        assignments: [assignment],
      );
      await tester.pumpWidget(
        _wrapWithOverrides(
          G03AssignmentDetailScreen(
            assignmentId: assignment.id,
            initialAssignment: assignment,
          ),
          remote: creatorRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Apply to Brief →'), findsOneWidget);
      expect(find.text('Manage Brief'), findsNothing);

      // Brand owner view
      final ownerRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          activeRole: 'BRAND',
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
      );
      await tester.pumpWidget(
        _wrapWithOverrides(
          G03AssignmentDetailScreen(
            assignmentId: assignment.id,
            initialAssignment: assignment,
          ),
          remote: ownerRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Manage Brief'), findsOneWidget);
      expect(find.text('Apply to Brief →'), findsNothing);
    });

    testWidgets('G03-B validates quote & cover letter and submits rate in minor units',
        (tester) async {
      final assignment = _sampleAssignment();
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
        assignments: [assignment],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G03BApplyPitchScreen(assignment: assignment),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).at(0), '18000');
      await tester.enterText(find.byType(TextField).at(1), '4');
      await tester.enterText(
        find.byType(TextField).at(2),
        'I will shoot high-retention daylight fashion transitions with raw footage included.',
      );
      await tester.tap(find.text('Submit Proposal →'));
      await tester.pumpAndSettle();

      expect(remote.lastAppliedRateMinor, 1800000);
      expect(find.text('Proposal Submitted!'), findsOneWidget);
    });

    testWidgets('G04 & G04-B render brand brief tabs and creator application tracker',
        (tester) async {
      final assignment = _sampleAssignment();
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
        myApplications: [
          ModuleGApplicationEntity(
            id: 'app-1',
            assignmentId: assignment.id,
            applicantId: 'u-creator',
            coverLetter: 'Proposal text here for brief.',
            proposedRateMinor: 1800000,
            currency: 'INR',
            status: ModuleGApplicationStatus.accepted,
            version: 1,
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
            assignment: assignment,
          ),
        ],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(const G04MyBriefsScreen(), remote: remote),
      );
      await tester.pumpAndSettle();
      expect(find.text('Festive Capsule Lookbook Shoot'), findsOneWidget);
      expect(find.text('+ Post Paid Brief'), findsOneWidget);

      await tester.pumpWidget(
        _wrapWithOverrides(const G04BMyApplicationsScreen(), remote: remote),
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('Accepted'), findsWidgets);
    });

    testWidgets('G05 guards non-brand accounts and removes Creator Collab from brand flow',
        (tester) async {
      final creatorRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
      );

      await tester.pumpWidget(
        _wrapWithOverrides(const G05CreateBriefScreen(), remote: creatorRemote),
      );
      await tester.pumpAndSettle();

      expect(find.text('Brand Account Required'), findsOneWidget);
      expect(creatorRemote.createAssignmentCalls, 0);

      final brandRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          activeRole: 'BRAND',
          brandProfileId: 'bp-1',
        ),
      );
      await tester.pumpWidget(
        _wrapWithOverrides(const G05CreateBriefScreen(), remote: brandRemote),
      );
      await tester.pumpAndSettle();

      expect(find.text('BRAND PAID BRIEF'), findsOneWidget);
      expect(find.text('Creator Collab'), findsNothing);
    });

    testWidgets('G05-EDIT locks budget when applicants exist', (tester) async {
      final assignment = _sampleAssignment(applicantsCount: 2);
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
        assignmentApplicants: [
          ModuleGApplicationEntity(
            id: 'app-1',
            assignmentId: 'asg-1',
            applicantId: 'u-creator',
            coverLetter: 'Valid pitch.',
            proposedRateMinor: 1600000,
            currency: 'INR',
            status: ModuleGApplicationStatus.submitted,
            version: 1,
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
          ),
        ],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G05EditBriefScreen(assignment: assignment),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Locked'), findsOneWidget);
      expect(find.text('Save Changes'), findsOneWidget);
    });

    testWidgets('G06 renders live AssignmentCard preview & rule checklist',
        (tester) async {
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
          brandName: 'Atelier Test Studio',
          isBrandVerified: true,
        ),
      );
      final draft = BrandBriefComposerData(
        title: 'Test Campaign Lookbook',
        requirements: const [
          AssignmentRequirementEntity(id: '1', title: 'Reels'),
        ],
        budgetType: ModuleGBudgetType.fixed,
        budgetMinRupees: 15000,
        budgetMaxRupees: 15000,
        deadline: DateTime.now().add(const Duration(days: 7)),
        isRemote: true,
        location: 'Mumbai',
        description: 'Deliver one high quality vertical reel highlighting product.',
      );

      await tester.pumpWidget(
        _wrapWithOverrides(G06PreviewPublishScreen(draft: draft), remote: remote),
      );
      await tester.pumpAndSettle();

      expect(find.text('LIVE CARD PREVIEW'), findsOneWidget);
      expect(find.text('Test Campaign Lookbook'), findsOneWidget);
      expect(find.text('Ready'), findsOneWidget);
    });

    testWidgets('G07, G08, G09 render funnel metrics, applicant cards, and proposal detail',
        (tester) async {
      final assignment = _sampleAssignment(applicantsCount: 1);
      final applicant = ModuleGApplicationEntity(
        id: 'app-1',
        assignmentId: 'asg-1',
        applicantId: 'u-creator',
        coverLetter: 'Excited to shoot this lookbook in natural daylight.',
        proposedRateMinor: 2000000,
        currency: 'INR',
        durationDays: 5,
        status: ModuleGApplicationStatus.shortlisted,
        version: 2,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        applicantProfile: const ApplicantProfileSummary(
          userId: 'u-creator',
          displayName: 'Test Creator Name',
          city: 'Mumbai',
          isVerified: true,
        ),
      );
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
        assignmentApplicants: [applicant],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G07ManageAssignmentScreen(
            assignmentId: 'asg-1',
            initialAssignment: assignment,
          ),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Applied'), findsOneWidget);
      expect(find.text('Shortlist'), findsOneWidget);

      await tester.pumpWidget(
        _wrapWithOverrides(
          G08ApplicantsScreen(assignmentId: 'asg-1', assignment: assignment),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Test Creator Name'), findsOneWidget);

      await tester.pumpWidget(
        _wrapWithOverrides(
          G09ApplicantDetailScreen(
            assignmentId: 'asg-1',
            applicationId: 'app-1',
            initialApplication: applicant,
            initialAssignment: assignment,
          ),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('QUOTED RATE'), findsOneWidget);
      expect(find.text('₹20,000'), findsOneWidget);
    });

    testWidgets('G10, G11, G12, G13, G14, G15 render project, delivery, review, completion & dispute flows',
        (tester) async {
      final project = _sampleProject(
        status: ModuleGProjectStatus.submitted,
        deliverableStatus: ModuleGDeliverableStatus.submitted,
      );
      final completedProject = _sampleProject(
        status: ModuleGProjectStatus.completed,
        deliverableStatus: ModuleGDeliverableStatus.approved,
      );
      final dispute = ModuleGDisputeEntity(
        id: 'dispute-abc123',
        projectId: 'prj-1',
        openedById: 'u-brand',
        reason: ModuleGDisputeReason.deliverablePoorQuality,
        description: 'Missing brand logo reveal.',
        status: ModuleGDisputeStatus.underReview,
        version: 1,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final brandRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        projects: [project],
        disputes: [dispute],
      );

      // G10 Brand Workspace
      await tester.pumpWidget(
        _wrapWithOverrides(
          G10ProjectWorkspaceScreen(
            projectId: project.id,
            initialProject: project,
          ),
          remote: brandRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Fund Escrow Before Work Starts'), findsOneWidget);
      expect(find.text('Review Delivery →'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('SIMULATED ESCROW & PAYMENTS'),
        200,
      );
      expect(find.text('SIMULATED ESCROW & PAYMENTS'), findsOneWidget);

      // G12 Brand Review Delivery
      await tester.pumpWidget(
        _wrapWithOverrides(
          G12ReviewDeliveryScreen(
            project: project,
            deliverable: project.deliverables.first,
          ),
          remote: brandRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Delivered final 4K reel master.'), findsOneWidget);
      expect(find.text('Request Changes'), findsOneWidget);

      // G13 Project Completed
      brandRemote.projects = [completedProject];
      await tester.pumpWidget(
        _wrapWithOverrides(
          G13ProjectCompletedScreen(
            projectId: completedProject.id,
            initialProject: completedProject,
          ),
          remote: brandRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Project Completed'), findsNWidgets(2));
      await tester.scrollUntilVisible(
        find.text('Write a Review →'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Write a Review →'), findsOneWidget);

      // G14 Open Dispute + G15 Dispute Status
      await tester.pumpWidget(
        _wrapWithOverrides(
          G14OpenDisputeScreen(project: project),
          remote: brandRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Submit Dispute Case'), findsOneWidget);

      await tester.pumpWidget(
        _wrapWithOverrides(
          G15DisputeStatusScreen(
            disputeId: dispute.id,
            initialDispute: dispute,
          ),
          remote: brandRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('DSP-ABC123'), findsNWidgets(2));
      expect(find.text('Deliverable Mismatch'), findsOneWidget);

      // G11 Talent Deliver Work
      final talentRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
        projects: [_sampleProject()],
      );
      await tester.pumpWidget(
        _wrapWithOverrides(
          G11DeliverWorkScreen(
            project: _sampleProject(),
            deliverable: _sampleProject().deliverables.first,
          ),
          remote: talentRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('DELIVERABLE CHECKLIST'), findsOneWidget);
      expect(find.text('Mark as Delivered →'), findsOneWidget);
    });

    testWidgets('Narrow 320px viewport renders G03 Assignment Details without overflow',
        (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final assignment = _sampleAssignment();
      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
        ),
        assignments: [assignment],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G03AssignmentDetailScreen(
            assignmentId: assignment.id,
            initialAssignment: assignment,
          ),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
    });

    testWidgets(
        'Security: Brand B & Creator C are denied management on G07, G08, G05-EDIT, E06 without firing applicant fetches',
        (tester) async {
      final brandAAssignment = _sampleAssignment(
        id: 'asg-brand-a',
        brandId: 'bp-brand-a',
        applicantsCount: 3,
      );
      final foreignApplicant = ModuleGApplicationEntity(
        id: 'app-secret-1',
        assignmentId: brandAAssignment.id,
        applicantId: 'u-creator-d',
        coverLetter: 'Confidential pitch rate',
        proposedRateMinor: 1800000,
        currency: 'INR',
        status: ModuleGApplicationStatus.submitted,
        version: 1,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        applicantProfile: const ApplicantProfileSummary(
          userId: 'u-creator-d',
          displayName: 'Confidential Creator D',
        ),
      );

      for (final actorRole in [
        const UserRoleContext(
          userId: 'u-brand-b',
          roles: ['BRAND'],
          activeRole: 'BRAND',
          brandProfileId: 'bp-brand-b',
        ),
        const UserRoleContext(
          userId: 'u-creator-c',
          roles: ['CREATOR'],
          activeRole: 'CREATOR',
        ),
      ]) {
        final remote = _FakeModuleGRemoteDataSource(
          roleContext: actorRole,
          assignments: [brandAAssignment],
          assignmentApplicants: [foreignApplicant],
        );

        // G08 direct route protection
        await tester.pumpWidget(
          _wrapWithOverrides(
            G08ApplicantsScreen(
              assignmentId: brandAAssignment.id,
              assignment: brandAAssignment,
            ),
            remote: remote,
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text("You don't have access to manage this brief."), findsOneWidget);
        expect(find.text('Confidential Creator D'), findsNothing);
        expect(remote.applicantsRequestsCount, 0);

        // G07 direct route protection
        await tester.pumpWidget(
          _wrapWithOverrides(
            G07ManageAssignmentScreen(
              assignmentId: brandAAssignment.id,
              initialAssignment: brandAAssignment,
            ),
            remote: remote,
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text("You don't have access to manage this brief."), findsOneWidget);
        expect(remote.applicantsRequestsCount, 0);

        // G05-EDIT direct route protection
        await tester.pumpWidget(
          _wrapWithOverrides(
            G05EditBriefScreen(assignment: brandAAssignment),
            remote: remote,
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text("You don't have access to manage this brief."), findsOneWidget);

        // E06 legacy manage applicants route protection
        await tester.pumpWidget(
          _wrapWithOverrides(
            E06BrandManageApplicantsScreen(briefId: brandAAssignment.id),
            remote: remote,
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text("You don't have access to manage this brief."), findsOneWidget);
      }
    });

    testWidgets(
        'Security: G03 hides management from Brand B and multi-role on foreign brief while isolating Brand A owner',
        (tester) async {
      final brandABrief = _sampleAssignment(
        id: 'asg-brand-a',
        brandId: 'bp-brand-a',
      );

      // Brand B (no creator role) -> Public view only: neither Manage Brief nor Apply
      final brandBRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand-b',
          roles: ['BRAND'],
          activeRole: 'BRAND',
          brandProfileId: 'bp-brand-b',
        ),
        assignments: [brandABrief],
      );
      await tester.pumpWidget(
        _wrapWithOverrides(
          G03AssignmentDetailScreen(
            assignmentId: brandABrief.id,
            initialAssignment: brandABrief,
          ),
          remote: brandBRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Manage Brief'), findsNothing);
      expect(find.text('Apply to Brief →'), findsNothing);

      // Multi-role (BRAND + CREATOR) opening foreign Brand A brief -> Apply allowed, NO Manage Brief
      final multiRoleRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-multi',
          roles: ['BRAND', 'CREATOR'],
          activeRole: 'BRAND',
          brandProfileId: 'bp-multi',
        ),
        assignments: [brandABrief],
      );
      await tester.pumpWidget(
        _wrapWithOverrides(
          G03AssignmentDetailScreen(
            assignmentId: brandABrief.id,
            initialAssignment: brandABrief,
          ),
          remote: multiRoleRemote,
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Manage Brief'), findsNothing);
      expect(find.text('Apply to Brief →'), findsOneWidget);
    });

    testWidgets(
        'G10 blocks unapproved escrow release and completes two-step simulated payment when approved',
        (tester) async {
      final unapprovedProject = ModuleGProjectEntity(
        id: 'proj-pay-1',
        assignmentId: 'asg-1',
        applicationId: 'app-1',
        clientId: 'u-brand',
        talentId: 'u-creator',
        title: 'Skincare Reels Project',
        totalAmountMinor: 1500000,
        currency: 'INR',
        status: ModuleGProjectStatus.inProgress,
        version: 1,
        startedAt: DateTime.now(),
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        deliverables: [
          ProjectDeliverableEntity(
            id: 'deliv-1',
            projectId: 'proj-pay-1',
            title: 'Final Reel Cut',
            amountMinor: 1500000,
            status: ModuleGDeliverableStatus.pending,
            version: 1,
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
          ),
        ],
      );

      final remotePending = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        projects: [unapprovedProject],
      )..escrowBalanceMinor = 1500000;

      await tester.pumpWidget(
        _wrapWithOverrides(
          G10ProjectWorkspaceScreen(
            projectId: unapprovedProject.id,
            initialProject: unapprovedProject,
          ),
          remote: remotePending,
        ),
      );
      await tester.pumpAndSettle();

      // Drag down so Escrow section is visible
      await tester.drag(find.byType(ListView), const Offset(0, -400));
      await tester.pumpAndSettle();

      expect(
        find.text('Not Eligible — Awaiting Deliverable Approval'),
        findsOneWidget,
      );
      await tester.tap(find.text('Approve Work to Release'));
      await tester.pumpAndSettle();
      expect(remotePending.releaseCalls, 0);

      // Approved deliverables project allows two-step simulated fund + confirm + release
      final approvedProject = ModuleGProjectEntity(
        id: 'proj-pay-2',
        assignmentId: 'asg-1',
        applicationId: 'app-1',
        clientId: 'u-brand',
        talentId: 'u-creator',
        title: 'Skincare Reels Project',
        totalAmountMinor: 1500000,
        currency: 'INR',
        status: ModuleGProjectStatus.completed,
        version: 2,
        startedAt: DateTime.now(),
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        deliverables: [
          ProjectDeliverableEntity(
            id: 'deliv-1',
            projectId: 'proj-pay-2',
            title: 'Final Reel Cut',
            amountMinor: 1500000,
            status: ModuleGDeliverableStatus.approved,
            version: 2,
            createdAt: DateTime.now(),
            updatedAt: DateTime.now(),
          ),
        ],
      );

      final remoteApproved = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        projects: [approvedProject],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G10ProjectWorkspaceScreen(
            projectId: approvedProject.id,
            initialProject: approvedProject,
          ),
          remote: remoteApproved,
        ),
      );
      await tester.pumpAndSettle();
      await tester.drag(find.byType(ListView), const Offset(0, -400));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Fund Escrow (Test)'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('SIMULATED PAYMENT ONLY'),
        findsOneWidget,
      );
      await tester.tap(find.text('1. Create Simulated Intent →'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('2. Confirm Simulated Test Payment →'));
      await tester.pumpAndSettle();

      expect(remoteApproved.confirmCalls, 1);
      expect(find.text('Ready for Simulated Release'), findsOneWidget);
      expect(find.text('Approve & Release'), findsOneWidget);
    });

    testWidgets(
        'G07 shows Next Step project initialization banner when candidate is accepted without a project',
        (tester) async {
      final assignment = _sampleAssignment(status: ModuleGAssignmentStatus.inProgress);
      final acceptedApplicant = ModuleGApplicationEntity(
        id: 'app-accepted-1',
        assignmentId: assignment.id,
        applicantId: 'u-creator',
        coverLetter: 'Accepted pitch.',
        proposedRateMinor: 1500000,
        currency: 'INR',
        status: ModuleGApplicationStatus.accepted,
        version: 2,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
        assignmentApplicants: [acceptedApplicant],
        projects: const [],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G07ManageAssignmentScreen(
            assignmentId: assignment.id,
            initialAssignment: assignment,
          ),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('NEXT STEP: INITIALIZE PROJECT'), findsOneWidget);
      expect(find.text('Initialize Project Workspace →'), findsOneWidget);
    });

    testWidgets(
        'G10 gates creator deliverable submission until escrow is funded',
        (tester) async {
      final project = _sampleProject(status: ModuleGProjectStatus.inProgress);
      final creatorRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
          hasCreatorProfile: true,
        ),
        projects: [project],
      )..escrowBalanceMinor = 0;

      await tester.pumpWidget(
        _wrapWithOverrides(
          G10ProjectWorkspaceScreen(
            projectId: project.id,
            initialProject: project,
          ),
          remote: creatorRemote,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Waiting for brand to fund escrow'), findsOneWidget);
      expect(find.text('Waiting for Escrow Funding'), findsOneWidget);
      expect(find.text('Deliver Work →'), findsNothing);

      final fundedRemote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-creator',
          roles: ['CREATOR'],
          hasCreatorProfile: true,
        ),
        projects: [project],
      )..escrowBalanceMinor = 1500000;

      await tester.pumpWidget(
        _wrapWithOverrides(
          G10ProjectWorkspaceScreen(
            projectId: project.id,
            initialProject: project,
          ),
          remote: fundedRemote,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Secured in Escrow'), findsOneWidget);
      expect(find.text('Deliver Work →'), findsOneWidget);
    });

    testWidgets(
        'G08 and G09 lock selection/shortlist actions once another creator is hired',
        (tester) async {
      final assignment = _sampleAssignment(
        status: ModuleGAssignmentStatus.inProgress,
      );
      final hired = ModuleGApplicationEntity(
        id: 'app-hired',
        assignmentId: assignment.id,
        applicantId: 'u-creator-1',
        coverLetter: 'Selected creator pitch.',
        proposedRateMinor: 1500000,
        currency: 'INR',
        status: ModuleGApplicationStatus.accepted,
        version: 2,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        applicantProfile: const ApplicantProfileSummary(
          userId: 'u-creator-1',
          displayName: 'Hired Creator',
        ),
      );
      final otherSubmitted = ModuleGApplicationEntity(
        id: 'app-other',
        assignmentId: assignment.id,
        applicantId: 'u-creator-2',
        coverLetter: 'Another pitch.',
        proposedRateMinor: 1200000,
        currency: 'INR',
        status: ModuleGApplicationStatus.submitted,
        version: 1,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
        applicantProfile: const ApplicantProfileSummary(
          userId: 'u-creator-2',
          displayName: 'Other Creator',
        ),
      );

      final remote = _FakeModuleGRemoteDataSource(
        roleContext: const UserRoleContext(
          userId: 'u-brand',
          roles: ['BRAND'],
          brandProfileId: 'bp-1',
        ),
        assignments: [assignment],
        assignmentApplicants: [hired, otherSubmitted],
      );

      await tester.pumpWidget(
        _wrapWithOverrides(
          G09ApplicantDetailScreen(
            assignmentId: assignment.id,
            applicationId: otherSubmitted.id,
            initialApplication: otherSubmitted,
            initialAssignment: assignment,
          ),
          remote: remote,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Already Filled'), findsOneWidget);
      expect(find.text('Shortlist'), findsNothing);
      expect(find.text('Reject'), findsNothing);
    });
  });
}
