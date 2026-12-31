import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/features/creator_collaboration/data/datasources/creator_collab_remote_datasource.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/entities/creator_collab_entities.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/repositories/creator_collab_repository.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/screens/collab_detail_screen.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/screens/collab_incoming_interests_screen.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/screens/create_collab_request_screen.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/screens/my_collab_interests_screen.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/widgets/creator_collab_card.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/follow_connect_buttons.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_local_datasource.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_remote_datasource.dart';
import 'package:creatorconnect/features/module_g/domain/entities/module_g_entities.dart';
import 'package:creatorconnect/features/module_g/presentation/controllers/module_g_controllers.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/collab_home_screen.dart';

class _InMemoryCollabRepo implements CreatorCollabRepository {
  CollabRequestEntity request;
  List<CollabInterestEntity> incomingInterests;
  List<CollabInterestEntity> myInterests;
  final List<CreateCollabRequestInput> createdInputs = [];
  final List<String?> createdIdempotencyKeys = [];
  final List<CreateCollabInterestInput> submittedInterests = [];
  bool failDiscovery = false;
  bool throwOnSelect = false;
  bool throwVersionConflictOnUpdate = false;
  int getByIdCount = 0;

  _InMemoryCollabRepo({
    required this.request,
    this.incomingInterests = const [],
    this.myInterests = const [],
  });

  @override
  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    if (failDiscovery) {
      throw const CollabApiException(
        statusCode: 500,
        message: 'Could not reach creator collaborations.',
      );
    }
    return CollabPageResult(items: [request], hasMore: false);
  }

  @override
  Future<CollabPageResult<CollabRequestEntity>> listMine({
    CollabRequestStatus? status,
    String? cursor,
    int limit = 20,
  }) async =>
      CollabPageResult(items: [request], hasMore: false);

  @override
  Future<CollabRequestEntity> getById(String requestId) async {
    getByIdCount += 1;
    return request;
  }

  @override
  Future<CollabRequestEntity> createRequest(
    CreateCollabRequestInput input, {
    String? idempotencyKey,
  }) async {
    createdInputs.add(input);
    createdIdempotencyKeys.add(idempotencyKey);
    request = request.copyWith(
      status: input.publishNow
          ? CollabRequestStatus.published
          : CollabRequestStatus.draft,
    );
    return request;
  }

  @override
  Future<CollabRequestEntity> updateRequest(
    String requestId,
    UpdateCollabRequestInput input,
  ) async {
    if (throwVersionConflictOnUpdate) {
      throw const CollabApiException(
        statusCode: 409,
        code: 'COLLAB_VERSION_CONFLICT',
        message: 'This request was updated elsewhere — refreshing',
      );
    }
    return request.copyWith(version: request.version + 1);
  }

  @override
  Future<CollabRequestEntity> publishRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) async {
    request = request.copyWith(
      status: CollabRequestStatus.published,
      version: version + 1,
    );
    return request;
  }

  @override
  Future<CollabRequestEntity> pauseRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) async {
    request = request.copyWith(
      status: CollabRequestStatus.paused,
      version: version + 1,
    );
    return request;
  }

  @override
  Future<CollabRequestEntity> closeRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) async {
    request = request.copyWith(
      status: CollabRequestStatus.closed,
      version: version + 1,
    );
    return request;
  }

  @override
  Future<CollabRequestEntity> cancelRequest(
    String requestId, {
    required int version,
    String? reason,
    String? idempotencyKey,
  }) async {
    request = request.copyWith(
      status: CollabRequestStatus.cancelled,
      version: version + 1,
    );
    return request;
  }

  @override
  Future<CollabInterestEntity> submitInterest(
    String requestId,
    CreateCollabInterestInput input, {
    String? idempotencyKey,
  }) async {
    submittedInterests.add(input);
    final created = CollabInterestEntity(
      id: 'int-new',
      requestId: requestId,
      roleRequirementId: input.roleRequirementId,
      roleTitle: 'Photographer',
      responderUserId: 'creator-b',
      responder: const CollabAuthorSummary(
        userId: 'creator-b',
        displayName: 'Creator B',
      ),
      pitch: input.pitch,
      portfolioLinks: input.portfolioLinks,
      status: CollabInterestStatus.submitted,
      createdAt: DateTime(2026, 12, 20),
      updatedAt: DateTime(2026, 12, 20),
    );
    myInterests = [created, ...myInterests];
    request = request.copyWith(
      interestCount: request.interestCount + 1,
      viewerState: const CollabViewerState(
        isAuthor: false,
        hasResponded: true,
        myInterestId: 'int-new',
        myInterestStatus: CollabInterestStatus.submitted,
      ),
    );
    return created;
  }

  @override
  Future<CollabPageResult<CollabInterestEntity>> listInterestsForRequest(
    String requestId, {
    CollabInterestStatus? status,
    String? roleRequirementId,
    String? cursor,
    int limit = 20,
  }) async =>
      CollabPageResult(items: incomingInterests, hasMore: false);

  @override
  Future<CollabPageResult<CollabInterestEntity>> listMyInterests({
    CollabInterestStatus? status,
    String? cursor,
    int limit = 20,
  }) async =>
      CollabPageResult(items: myInterests, hasMore: false);

  @override
  Future<CollabInterestEntity> shortlistInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) async {
    final idx = incomingInterests.indexWhere((e) => e.id == interestId);
    final current = incomingInterests[idx];
    final next = CollabInterestEntity(
      id: current.id,
      requestId: current.requestId,
      roleRequirementId: current.roleRequirementId,
      roleTitle: current.roleTitle,
      responderUserId: current.responderUserId,
      responder: current.responder,
      pitch: current.pitch,
      status: CollabInterestStatus.shortlisted,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
    );
    incomingInterests = [...incomingInterests]..[idx] = next;
    return next;
  }

  @override
  Future<CollabSelectInterestResult> selectInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) async {
    if (throwOnSelect) {
      throw const CollabApiException(statusCode: 409, message: 'Role already filled');
    }
    final idx = incomingInterests.indexWhere((e) => e.id == interestId);
    final current = incomingInterests[idx];
    final selected = CollabInterestEntity(
      id: current.id,
      requestId: current.requestId,
      roleRequirementId: current.roleRequirementId,
      roleTitle: current.roleTitle,
      responderUserId: current.responderUserId,
      responder: current.responder,
      pitch: current.pitch,
      status: CollabInterestStatus.selected,
      authorDecisionNote: note,
      conversationId: 'conv-collab-42',
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
    );
    incomingInterests = [...incomingInterests]..[idx] = selected;
    request = request.copyWith(status: CollabRequestStatus.filled);
    return CollabSelectInterestResult(
      request: request,
      interest: selected,
      conversationId: 'conv-collab-42',
    );
  }

  @override
  Future<CollabInterestEntity> declineInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) async {
    final idx = incomingInterests.indexWhere((e) => e.id == interestId);
    final current = incomingInterests[idx];
    final declined = CollabInterestEntity(
      id: current.id,
      requestId: current.requestId,
      roleRequirementId: current.roleRequirementId,
      roleTitle: current.roleTitle,
      responderUserId: current.responderUserId,
      responder: current.responder,
      pitch: current.pitch,
      status: CollabInterestStatus.declined,
      authorDecisionNote: note,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
    );
    incomingInterests = [...incomingInterests]..[idx] = declined;
    return declined;
  }

  @override
  Future<CollabInterestEntity> withdrawInterest(
    String interestId, {
    String? idempotencyKey,
  }) async {
    final idx = myInterests.indexWhere((e) => e.id == interestId);
    final current = myInterests[idx];
    final withdrawn = CollabInterestEntity(
      id: current.id,
      requestId: current.requestId,
      roleRequirementId: current.roleRequirementId,
      roleTitle: current.roleTitle,
      responderUserId: current.responderUserId,
      responder: current.responder,
      pitch: current.pitch,
      status: CollabInterestStatus.withdrawn,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
      requestSummary: current.requestSummary,
    );
    myInterests = [...myInterests]..[idx] = withdrawn;
    return withdrawn;
  }
}

class _FakeModuleGRemoteForCollab extends ModuleGRemoteDataSource {
  @override
  Future<List<TaxonomyCategory>> getCategories() async => const [
    TaxonomyCategory(
      id: '11111111-1111-1111-1111-111111111111',
      slug: 'fashion',
      name: 'Fashion',
    ),
  ];

  @override
  Future<List<TaxonomySkill>> getSkills() async => const [
    TaxonomySkill(
      id: '22222222-2222-2222-2222-222222222222',
      slug: 'reels-editing',
      name: 'Reels Editing',
    ),
  ];

  @override
  Future<AssignmentSearchResult> searchDiscoveryAssignments(
    AssignmentSearchFilter filter, {
    String? cursor,
    int limit = 20,
    dynamic cancelToken,
    bool hydrateBrands = true,
  }) async =>
      const AssignmentSearchResult(items: [], hasMore: false);
}

CollabRequestEntity _sampleRequest({
  bool isAuthor = false,
  bool hasResponded = false,
  CollabInterestStatus? myStatus,
  String? conversationId,
  CollabRequestStatus status = CollabRequestStatus.published,
  int openSlots = 1,
}) {
  return CollabRequestEntity(
    id: 'req-1',
    authorUserId: 'author-1',
    author: const CollabAuthorSummary(
      userId: 'author-1',
      displayName: 'Ananya Verma',
      roles: ['CREATOR'],
      isVerified: true,
      city: 'Mumbai',
      countryCode: 'IN',
    ),
    category: const CollabCategorySummary(
      id: '11111111-1111-1111-1111-111111111111',
      slug: 'fashion',
      name: 'Fashion',
    ),
    title: 'Golden Hour Lookbook Shoot',
    summary:
        'Looking for a photographer and stylist for an evening editorial lookbook.',
    collaborationGoal: 'Produce 3 co-authored reels and 10 editorial stills',
    deliverableSummary: 'Color-graded footage + 10 retouched stills',
    workMode: CollabWorkMode.inPerson,
    countryCode: 'IN',
    city: 'Mumbai',
    vibeTags: const ['editorial', 'golden-hour'],
    roles: [
      CollabRoleRequirement(
        id: 'role-photo',
        roleTitle: 'Photographer',
        description: 'Portraits on 50mm lens',
        requiredCount: 1,
        selectedCount: openSlots == 0 ? 1 : 0,
        openSlots: openSlots,
      ),
      const CollabRoleRequirement(
        id: 'role-mua',
        roleTitle: 'Makeup Artist',
        requiredCount: 1,
        selectedCount: 1,
        openSlots: 0,
      ),
    ],
    status: status,
    responseDeadline: DateTime.now().toUtc().add(const Duration(days: 5)),
    interestCount: 2,
    version: 3,
    viewerState: CollabViewerState(
      isAuthor: isAuthor,
      hasResponded: hasResponded,
      myInterestId: hasResponded ? 'int-1' : null,
      myInterestStatus: myStatus,
      conversationId: conversationId,
    ),
    createdAt: DateTime(2026, 12, 10),
    updatedAt: DateTime(2026, 12, 10),
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    final binding = TestWidgetsFlutterBinding.ensureInitialized();
    binding.platformDispatcher.views.first.physicalSize = const Size(1080, 2400);
    binding.platformDispatcher.views.first.devicePixelRatio = 2.0;
  });

  tearDown(() {
    final binding = TestWidgetsFlutterBinding.ensureInitialized();
    binding.platformDispatcher.views.first.resetPhysicalSize();
    binding.platformDispatcher.views.first.resetDevicePixelRatio();
  });

  group('Creator Collaboration Entities & Serialization', () {
    test('parses DTO safely including unknown enums and nullable fields', () {
      final entity = CollabRequestEntity.fromJson(const {
        'id': 'req-json-1',
        'authorUserId': 'auth-user-99',
        'author': {
          'userId': 'auth-user-99',
          'displayName': 'Rhea Kapoor',
          'avatarUrl': null,
          'roles': ['PODCASTER'],
          'isVerified': false,
          'city': null,
          'countryCode': null,
        },
        'title': 'Indie Podcast Co-Host',
        'summary': 'Recording weekly 45 min creator economy episodes.',
        'collaborationGoal': 'Launch Season 1 (6 episodes)',
        'workMode': 'FUTURE_MODE',
        'status': 'UNSEEN_FUTURE_STATUS',
        'vibeTags': ['podcast', 'storytelling'],
        'roles': [
          {
            'id': 'r-1',
            'roleTitle': 'Audio Producer',
            'requiredCount': 2,
            'selectedCount': 1,
            'openSlots': 1,
            'displayOrder': 0,
          },
        ],
        'version': 2,
        'createdAt': '2026-12-20T10:00:00.000Z',
        'updatedAt': '2026-12-20T10:00:00.000Z',
      });

      expect(entity.authorUserId, 'auth-user-99');
      expect(entity.status, CollabRequestStatus.unknown);
      expect(entity.workMode, CollabWorkMode.unknown);
      expect(entity.totalOpenSlots, 1);
      expect(entity.viewerState, isNull);
    });

    test('CreateCollabRequestInput serializes zero financial keys and validates HTTP URLs', () {
      const input = CreateCollabRequestInput(
        title: 'Editorial Shoot',
        summary: 'Twenty characters long creative collaboration summary.',
        collaborationGoal: 'Build shared reel',
        workMode: CollabWorkMode.hybrid,
        city: 'Bengaluru',
        roles: [CollabRoleInput(roleTitle: 'Stylist', requiredCount: 2)],
        publishNow: true,
      );
      final json = input.toJson();
      expect(json.containsKey('budget'), isFalse);
      expect(json.containsKey('currency'), isFalse);
      expect(json.containsKey('amount'), isFalse);
      expect(json['workMode'], 'HYBRID');
      expect(json['publishNow'], isTrue);

      expect(isValidHttpUrl('https://instagram.com/reel/123'), isTrue);
      expect(isValidHttpUrl('ftp://invalid.com/file'), isFalse);
      expect(isValidHttpUrl('https://user:pass@bad.com/path'), isFalse);
    });

    test('CollabDiscoveryFilter clamps limit and serializes skillIds cleanly', () {
      const filter = CollabDiscoveryFilter(
        query: 'editorial',
        skillIds: ['s-1', 's-2'],
        workMode: CollabWorkMode.remote,
        includeRemote: true,
        sort: CollabSortOption.deadline,
      );
      final q = filter.toQueryParameters(limit: 99);
      expect(q['limit'], 50);
      expect(q['skillIds'], ['s-1', 's-2']);
      expect(q['workMode'], 'REMOTE');
      expect(q['sort'], 'deadline');
    });

    test('CollabRolePolicy permits CREATOR, PROFESSIONAL, PODCASTER and rejects BRAND-only', () {
      expect(CollabRolePolicy.hasEligibleRole(['CREATOR']), isTrue);
      expect(CollabRolePolicy.hasEligibleRole(['PROFESSIONAL']), isTrue);
      expect(CollabRolePolicy.hasEligibleRole(['PODCASTER']), isTrue);
      expect(CollabRolePolicy.hasEligibleRole(['BRAND']), isFalse);
    });
  });

  group('Creator Collaboration Widgets & Flows', () {
    testWidgets('CreatorCollabCard hides currency and adapts CTA per ownership/response state', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                CreatorCollabCard(
                  request: _sampleRequest(isAuthor: false),
                  currentUserId: 'creator-b',
                  canExpressInterest: true,
                  onTapCard: () {},
                ),
                CreatorCollabCard(
                  request: _sampleRequest(isAuthor: true),
                  currentUserId: 'author-1',
                  canExpressInterest: false,
                  onTapCard: () {},
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.text('Creative Collaboration'), findsNWidgets(2));
      expect(find.text('Express Interest'), findsOneWidget);
      expect(find.text('Manage'), findsOneWidget);
      expect(find.textContaining('₹'), findsNothing);
    });

    testWidgets('CreateCollabRequestScreen blocks Brand-only accounts and completes 6-step flow for Creator', (
      tester,
    ) async {
      final repo = _InMemoryCollabRepo(request: _sampleRequest(isAuthor: true));

      // 1. Brand-only account guard
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'brand-1',
                roles: ['BRAND'],
                activeRole: 'BRAND',
                brandProfileId: 'brand-prof-1',
              ),
            ),
            creatorCollabRepositoryProvider.overrideWithValue(repo),
            moduleGRemoteDataSourceProvider.overrideWithValue(
              _FakeModuleGRemoteForCollab(),
            ),
          ],
          child: const MaterialApp(home: CreateCollabRequestScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('Creator, Pro, or Podcaster Role Required'),
        findsOneWidget,
      );

      // 2. Creator completes multi-step flow cleanly with narrow width
      tester.view.physicalSize = const Size(320, 760);
      tester.view.devicePixelRatio = 1.0;

      await tester.pumpWidget(
        ProviderScope(
          key: UniqueKey(),
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'author-1',
                roles: ['CREATOR'],
                activeRole: 'CREATOR',
                hasCreatorProfile: true,
              ),
            ),
            creatorCollabRepositoryProvider.overrideWithValue(repo),
            moduleGRemoteDataSourceProvider.overrideWithValue(
              _FakeModuleGRemoteForCollab(),
            ),
          ],
          child: const MaterialApp(home: CreateCollabRequestScreen()),
        ),
      );
      await tester.pumpAndSettle();

      // Validation blocks advancing with empty step 1
      await tester.tap(find.text('Continue'));
      await tester.pump();
      expect(
        find.text('Title is required and must be 160 characters or fewer.'),
        findsOneWidget,
      );

      // Fill Step 1
      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Monsoon Editorial Series');
      await tester.enterText(fields.at(1), 'Shoot 3 vertical portfolio reels');
      await tester.enterText(
        fields.at(2),
        'Looking for an editorial stylist and DOP for shared portfolio reels.',
      );
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 2: Category & Skills
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Fashion'));
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 3: Location & Mode (default Remote -> advance)
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 4: Roles
      expect(tester.takeException(), isNull);
      await tester.enterText(find.byType(TextField).first, 'Videographer');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 5: Reference media (optional)
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // Step 6: Review & Publish
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Publish Collaboration'));
      await tester.pumpAndSettle();

      expect(repo.createdInputs.length, 1);
      expect(repo.createdInputs.first.publishNow, isTrue);
      expect(repo.createdIdempotencyKeys.first, isNotNull);
      expect(find.byType(CollabDetailScreen), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('CollabDetailScreen enforces ownership and submits Express Interest pitch', (
      tester,
    ) async {
      final repo = _InMemoryCollabRepo(request: _sampleRequest(isAuthor: false));

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'creator-b',
                roles: ['CREATOR'],
                activeRole: 'CREATOR',
                hasCreatorProfile: true,
              ),
            ),
            creatorCollabRepositoryProvider.overrideWithValue(repo),
          ],
          child: const MaterialApp(home: CollabDetailScreen(requestId: 'req-1')),
        ),
      );
      await tester.pumpAndSettle();

      // Non-author sees Express Interest, never Manage / Edit Request
      expect(find.text('Express Interest'), findsOneWidget);
      expect(find.text('Edit Request'), findsNothing);
      expect(find.text('View Incoming Interests (2)'), findsNothing);

      await tester.tap(find.text('Express Interest'));
      await tester.pumpAndSettle();
      expect(find.text('Express Collaboration Interest'), findsOneWidget);

      await tester.enterText(
        find.byType(TextFormField).first,
        'I shoot 50mm portraits and can bring lighting.',
      );
      await tester.tap(find.text('Submit Interest'));
      await tester.pumpAndSettle();

      expect(repo.submittedInterests.length, 1);
      expect(repo.submittedInterests.first.roleRequirementId, 'role-photo');
    });

    testWidgets('Author selects incoming interest and opens returned conversation', (
      tester,
    ) async {
      final interest = CollabInterestEntity(
        id: 'int-1',
        requestId: 'req-1',
        roleRequirementId: 'role-photo',
        roleTitle: 'Photographer',
        responderUserId: 'creator-b',
        responder: const CollabAuthorSummary(
          userId: 'creator-b',
          displayName: 'Devika Rao',
          isVerified: true,
        ),
        pitch: 'Excited to shoot golden hour frames together.',
        status: CollabInterestStatus.submitted,
        createdAt: DateTime(2026, 12, 12),
        updatedAt: DateTime(2026, 12, 12),
      );
      final repo = _InMemoryCollabRepo(
        request: _sampleRequest(isAuthor: true),
        incomingInterests: [interest],
      );

      String? openedChatId;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            creatorCollabRepositoryProvider.overrideWithValue(repo),
          ],
          child: MaterialApp(
            onGenerateRoute: (settings) {
              if (settings.name == '/chat') {
                openedChatId = settings.arguments as String?;
                return MaterialPageRoute(
                  builder: (_) => const Scaffold(body: Text('Chat Thread')),
                );
              }
              return null;
            },
            home: const CollabIncomingInterestsScreen(requestId: 'req-1'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Devika Rao'), findsOneWidget);
      await tester.tap(find.text('Select'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm Selection'));
      await tester.pumpAndSettle();

      expect(find.text('Open Chat'), findsAtLeastNWidgets(1));
      await tester.tap(find.text('Open Chat').first);
      await tester.pumpAndSettle();
      expect(openedChatId, 'conv-collab-42');
    });

    testWidgets('MyCollabInterestsScreen supports withdraw and Open Chat', (
      tester,
    ) async {
      final repo = _InMemoryCollabRepo(
        request: _sampleRequest(),
        myInterests: [
          CollabInterestEntity(
            id: 'int-mine',
            requestId: 'req-1',
            roleRequirementId: 'role-photo',
            roleTitle: 'Photographer',
            responderUserId: 'creator-b',
            responder: const CollabAuthorSummary(
              userId: 'creator-b',
              displayName: 'Creator B',
            ),
            pitch: 'Let us shoot together!',
            status: CollabInterestStatus.shortlisted,
            authorDecisionNote: 'Loved your lighting style',
            createdAt: DateTime(2026, 12, 12),
            updatedAt: DateTime(2026, 12, 12),
            requestSummary: const CollabRequestSummary(
              id: 'req-1',
              title: 'Golden Hour Lookbook Shoot',
              status: CollabRequestStatus.published,
              workMode: CollabWorkMode.inPerson,
              authorUserId: 'author-1',
            ),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            creatorCollabRepositoryProvider.overrideWithValue(repo),
          ],
          child: const MaterialApp(home: MyCollabInterestsScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Golden Hour Lookbook Shoot'), findsOneWidget);
      expect(find.text('Shortlisted'), findsAtLeastNWidgets(1));
      expect(find.text('Author note: Loved your lighting style'), findsOneWidget);

      await tester.tap(find.text('Withdraw'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Withdraw').last);
      await tester.pumpAndSettle();

      expect(repo.myInterests.first.status, CollabInterestStatus.withdrawn);
    });

    testWidgets('CollabHomeScreen shows partial failure banner while preserving available feed', (
      tester,
    ) async {
      final repo = _InMemoryCollabRepo(request: _sampleRequest())
        ..failDiscovery = true;

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'creator-b',
                roles: ['CREATOR'],
                activeRole: 'CREATOR',
                hasCreatorProfile: true,
              ),
            ),
            moduleGRemoteDataSourceProvider.overrideWithValue(
              _FakeModuleGRemoteForCollab(),
            ),
            assignmentDiscoveryProvider.overrideWith(
              (ref) => AssignmentDiscoveryNotifier(
                _FakeModuleGRemoteForCollab(),
                ModuleGLocalDataSource(),
              ),
            ),
            creatorCollabRepositoryProvider.overrideWithValue(repo),
          ],
          child: const MaterialApp(home: CollabHomeScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.textContaining('Creator Collabs: Could not reach creator collaborations.'),
        findsOneWidget,
      );
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Post Collaboration'), findsOneWidget);
      expect(find.text('Create Paid Brief'), findsNothing);
      expect(find.text('Create Paid Assignment'), findsNothing);
    });

    testWidgets('FollowButton renders honest unavailable state and supports follow/unfollow rollback when enabled', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: FollowButton(
              state: FollowButtonState.unavailable,
              isSupported: false,
            ),
          ),
        ),
      );
      expect(find.text('Follow unavailable'), findsOneWidget);

      FollowButtonState state = FollowButtonState.follow;
      await tester.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (context, setState) => Scaffold(
              body: FollowButton(
                state: state,
                isSupported: true,
                targetName: 'Priya',
                onFollow: () async =>
                    setState(() => state = FollowButtonState.following),
                onUnfollow: () async =>
                    setState(() => state = FollowButtonState.follow),
              ),
            ),
          ),
        ),
      );
      expect(find.text('Follow'), findsOneWidget);
      await tester.tap(find.text('Follow'));
      await tester.pumpAndSettle();
      expect(find.text('Following'), findsOneWidget);

      await tester.tap(find.text('Following'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Unfollow'));
      await tester.pumpAndSettle();
      expect(find.text('Follow'), findsOneWidget);
    });

    testWidgets('CreateCollabRequestScreen edit mode auto-refreshes version on 409 COLLAB_VERSION_CONFLICT', (
      tester,
    ) async {
      final repo = _InMemoryCollabRepo(
        request: _sampleRequest(isAuthor: true).copyWith(version: 3),
      )..throwVersionConflictOnUpdate = true;

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'author-1',
                roles: ['CREATOR'],
                activeRole: 'CREATOR',
                hasCreatorProfile: true,
              ),
            ),
            creatorCollabRepositoryProvider.overrideWithValue(repo),
            moduleGRemoteDataSourceProvider.overrideWithValue(
              _FakeModuleGRemoteForCollab(),
            ),
          ],
          child: MaterialApp(
            home: CreateCollabRequestScreen(
              initialRequest: _sampleRequest(isAuthor: true).copyWith(version: 1),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Advance through all steps to Review & Save Changes
      for (var i = 0; i < 5; i++) {
        await tester.tap(find.text('Continue'));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();

      expect(repo.getByIdCount, 1);
      expect(
        find.textContaining('Synced latest server version (v3)'),
        findsOneWidget,
      );
    });
  });
}
