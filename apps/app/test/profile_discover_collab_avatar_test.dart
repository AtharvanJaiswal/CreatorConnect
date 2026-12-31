import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/core/widgets/safe_image.dart';
import 'package:creatorconnect/core/widgets/user_avatar.dart';
import 'package:creatorconnect/features/reviews/domain/entities/review_entities.dart';
import 'package:creatorconnect/features/campaigns/domain/entities/campaign_entities.dart';
import 'package:creatorconnect/features/campaigns/domain/repositories/campaign_repository.dart';
import 'package:creatorconnect/features/community/presentation/widgets/floating_plus_nav_bar.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d05_discover_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d10_brand_public_profile_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/profile_discovery_card.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_local_datasource.dart';
import 'package:creatorconnect/features/module_g/data/datasources/module_g_remote_datasource.dart';
import 'package:creatorconnect/features/module_g/domain/entities/module_g_entities.dart';
import 'package:creatorconnect/features/module_g/presentation/controllers/module_g_controllers.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/entities/creator_collab_entities.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/repositories/creator_collab_repository.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import 'package:creatorconnect/features/module_g/presentation/screens/collab_home_screen.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/presentation/screens/user_profile_screen.dart';

class _FakeCampaignRepository implements CampaignRepository {
  final List<ApplicationItem> applications;

  _FakeCampaignRepository({this.applications = const []});

  @override
  Future<List<ApplicationItem>> getMyApplications({String? status}) async =>
      applications;

  @override
  Future<List<CampaignBrief>> getBrandBriefs({String? status}) async => const [];

  @override
  Future<List<CampaignBrief>> getDiscoverBriefs({
    String? category,
    String? query,
  }) async =>
      const [];

  @override
  Future<CampaignBrief?> getBriefDetail(String id) async => null;

  @override
  Future<CampaignBrief> createBrief(
    CampaignBrief brief, {
    bool publishImmediately = false,
  }) async =>
      brief;

  @override
  Future<bool> publishBrief(String id) async => false;

  @override
  Future<List<ApplicationItem>> getBriefApplicants(
    String briefId, {
    String? status,
  }) async =>
      const [];

  @override
  Future<ApplicationItem?> getApplicationDetail(String id) async => null;

  @override
  Future<bool> submitApplication({
    required String briefId,
    required int proposedRate,
    required String coverLetter,
    required int estimatedDays,
    List<String> portfolioLinks = const [],
  }) async =>
      false;

  @override
  Future<bool> updateApplicantStatus(
    String applicationId,
    ApplicationStatus status, {
    String? rejectionReason,
  }) async =>
      false;

  @override
  Future<bool> acceptApplication(
    String briefId,
    String applicationId, {
    required int finalRate,
    List<MilestoneItem> milestones = const [],
  }) async =>
      false;

  @override
  Future<bool> withdrawApplication(String applicationId) async => false;

  @override
  Future<bool> toggleBookmarkBrief(String briefId) async => false;

  @override
  Future<List<String>> getSavedBriefIds() async => const [];

  @override
  Future<List<CampaignBrief>> getSavedBriefs() async => const [];
}

class _FakeModuleDDataSource extends ModuleDRemoteDataSource {
  final PublicProfileModel profile;
  final List<ProfileCardModel> discoverItems;

  _FakeModuleDDataSource(this.profile, {this.discoverItems = const []});

  @override
  Future<PublicProfileModel> getPublicProfile(
    String id, {
    String? roleHint,
  }) async =>
      profile;

  @override
  Future<DiscoverPageResult> getDiscoverPaged({
    required FilterState filter,
    String? query,
    String? cursor,
    dynamic cancelToken,
  }) async {
    final q = (query ?? '').trim().toLowerCase();
    final filtered = discoverItems.where((item) {
      if (q.isEmpty) return true;
      return '${item.name} ${item.handle} ${item.niche} ${item.city} ${item.role}'
          .toLowerCase()
          .contains(q);
    }).toList();
    return DiscoverPageResult(
      items: filtered,
      totalCount: filtered.length,
      hasMore: false,
    );
  }
}

class _FakeModuleGRemoteDataSource extends ModuleGRemoteDataSource {
  final List<AssignmentEntity> assignments;

  _FakeModuleGRemoteDataSource(this.assignments);

  @override
  Future<AssignmentSearchResult> searchDiscoveryAssignments(
    AssignmentSearchFilter filter, {
    String? cursor,
    int limit = 20,
    dynamic cancelToken,
    bool hydrateBrands = true,
  }) async {
    return AssignmentSearchResult(items: assignments, hasMore: false);
  }
}

class _TestCreatorCollabRepo implements CreatorCollabRepository {
  final List<CollabRequestEntity> items;

  _TestCreatorCollabRepo(this.items);

  @override
  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    dynamic cancelToken,
  }) async =>
      CollabPageResult(items: items, hasMore: false);

  @override
  Future<CollabPageResult<CollabRequestEntity>> listMine({
    CollabRequestStatus? status,
    String? cursor,
    int limit = 20,
  }) async =>
      const CollabPageResult(items: [], hasMore: false);

  @override
  Future<CollabRequestEntity> getById(String requestId) async => items.first;

  @override
  Future<CollabRequestEntity> createRequest(
    CreateCollabRequestInput input, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabRequestEntity> updateRequest(
    String requestId,
    UpdateCollabRequestInput input,
  ) =>
      throw UnimplementedError();

  @override
  Future<CollabRequestEntity> publishRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabRequestEntity> pauseRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabRequestEntity> closeRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabRequestEntity> cancelRequest(
    String requestId, {
    required int version,
    String? reason,
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabInterestEntity> submitInterest(
    String requestId,
    CreateCollabInterestInput input, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabPageResult<CollabInterestEntity>> listInterestsForRequest(
    String requestId, {
    CollabInterestStatus? status,
    String? roleRequirementId,
    String? cursor,
    int limit = 20,
  }) async =>
      const CollabPageResult(items: [], hasMore: false);

  @override
  Future<CollabPageResult<CollabInterestEntity>> listMyInterests({
    CollabInterestStatus? status,
    String? cursor,
    int limit = 20,
  }) async =>
      const CollabPageResult(items: [], hasMore: false);

  @override
  Future<CollabInterestEntity> shortlistInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabSelectInterestResult> selectInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabInterestEntity> declineInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();

  @override
  Future<CollabInterestEntity> withdrawInterest(
    String interestId, {
    String? idempotencyKey,
  }) =>
      throw UnimplementedError();
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    ProfileRepositoryImpl.resetForTesting();
    final binding = TestWidgetsFlutterBinding.ensureInitialized();
    binding.platformDispatcher.views.first.physicalSize = const Size(1080, 2400);
    binding.platformDispatcher.views.first.devicePixelRatio = 2.0;
  });

  tearDown(() {
    final binding = TestWidgetsFlutterBinding.ensureInitialized();
    binding.platformDispatcher.views.first.resetPhysicalSize();
    binding.platformDispatcher.views.first.resetDevicePixelRatio();
  });

  testWidgets('ME01 replaces Portfolio/Pro quick cards with My Applications & Refer and keeps Portfolio tab', (
    tester,
  ) async {
    final repo = _FakeCampaignRepository(
      applications: const [
        ApplicationItem(
          id: 'app-1',
          assignmentId: 'brief-1',
          briefTitle: 'Summer Reels Shoot',
          brandName: 'Zara India',
          brandLogo: '',
          applicantId: 'creator-1',
          applicantName: 'Priya Sharma',
          applicantHandle: '@priya',
          applicantAvatar: '',
          proposedRate: 15000,
          coverLetter: 'Excited to collaborate',
          deliverablesEstimatedDays: 5,
          status: ApplicationStatus.shortlisted,
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        routes: {
          '/campaigns/my-applications': (_) =>
              const Scaffold(body: Text('Applications Route')),
        },
        home: UserProfileScreen(campaignRepository: repo),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('My Applications'), findsOneWidget);
    expect(find.text('1 submitted'), findsOneWidget);
    expect(find.text('1 shortlisted'), findsOneWidget);
    expect(find.text('Refer'), findsOneWidget);
    expect(find.text('Pro Plan'), findsNothing);
    expect(find.text('F01'), findsNothing);

    // Dedicated Portfolio section/tab remains accessible
    final portfolioTab = find.text('Portfolio').last;
    await tester.ensureVisible(portfolioTab);
    await tester.tap(portfolioTab);
    await tester.pumpAndSettle();
    expect(find.text('MY PORTFOLIO (0)'), findsOneWidget);

    // Refer opens honest unavailable notice without fake codes
    await tester.ensureVisible(find.text('Refer'));
    await tester.tap(find.text('Refer'));
    await tester.pumpAndSettle();
    expect(find.text('Referrals Not Available Yet'), findsOneWidget);
  });

  testWidgets('D05 omits inline role/category chips and D07 filter sheet applies & resets filters', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleDDataSourceProvider.overrideWithValue(
            _FakeModuleDDataSource(
              const PublicProfileModel(
                id: 'u-1',
                userId: 'u-1',
                name: 'Ananya',
                handle: '@ananya',
                role: 'CREATOR',
                avatarUrl: '',
                coverUrl: '',
                city: 'Mumbai',
                state: 'India',
                bio: '',
              ),
            ),
          ),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: D05DiscoverHomeScreen(onOpenProfile: (_) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('All'), findsNothing);
    expect(find.text('All Categories'), findsNothing);
    expect(find.text('People & Brands'), findsNothing);
    expect(find.text('Work'), findsNothing);
    expect(find.byTooltip('Filter'), findsOneWidget);

    await tester.tap(find.byTooltip('Filter'));
    await tester.pumpAndSettle();
    expect(find.text('Filter Creators & Brands'), findsOneWidget);

    await tester.tap(find.text('Brand'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Fashion'));
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Show Results'));
    await tester.pumpAndSettle();

    // Active filter pills + numeric badge reflected cleanly
    expect(find.text('2'), findsOneWidget);
    expect(find.text('Brand'), findsOneWidget);
    expect(find.text('Fashion'), findsOneWidget);

    await tester.tap(find.text('Reset'));
    await tester.pumpAndSettle();
    expect(find.text('Reset'), findsNothing);
  });

  testWidgets('D05 filters available accounts live as the user types', (
    tester,
  ) async {
    const mockProfiles = [
      ProfileCardModel(
        id: 'p-1',
        userId: 'u-1',
        name: 'Priya Sharma',
        handle: '@priya',
        role: 'CREATOR',
        avatarUrl: '',
        niche: 'Fashion Reels',
        city: 'Mumbai',
        rating: 4.9,
        reviewCount: 12,
      ),
      ProfileCardModel(
        id: 'p-2',
        userId: 'u-2',
        name: 'Zara India',
        handle: '@zara_india',
        role: 'BRAND',
        avatarUrl: '',
        niche: 'Apparel',
        city: 'Delhi',
        rating: 4.8,
        reviewCount: 8,
      ),
    ];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleDDataSourceProvider.overrideWithValue(
            _FakeModuleDDataSource(
              const PublicProfileModel(
                id: 'u-1',
                userId: 'u-1',
                name: 'Priya Sharma',
                handle: '@priya',
                role: 'CREATOR',
                avatarUrl: '',
                coverUrl: '',
                city: 'Mumbai',
                state: 'India',
                bio: '',
              ),
              discoverItems: mockProfiles,
            ),
          ),
        ],
        child: MaterialApp(
          home: Scaffold(
            body: D05DiscoverHomeScreen(onOpenProfile: (_) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('People & Brands'), findsNothing);
    expect(find.text('Work'), findsNothing);
    expect(find.text('Priya Sharma'), findsOneWidget);
    expect(find.text('Zara India'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'Priya');
    await tester.pump();
    // Instant match before debounce settles
    expect(find.text('Priya Sharma'), findsOneWidget);
    expect(find.text('Zara India'), findsNothing);

    // Wait for debounced server refresh & verify authoritative match
    await tester.pumpAndSettle(const Duration(milliseconds: 500));
    expect(find.text('Priya Sharma'), findsOneWidget);
    expect(find.text('Zara India'), findsNothing);
    expect(find.text('1 MATCHING ACCOUNT'), findsOneWidget);
  });

  testWidgets('FloatingPlusBottomNavBar renders Collab tab instead of Alerts', (
    tester,
  ) async {
    int selected = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: const SizedBox.expand(),
          bottomNavigationBar: FloatingPlusBottomNavBar(
            currentIndex: 3,
            onSelectTab: (i) => selected = i,
            onTapPlus: () {},
          ),
        ),
      ),
    );

    expect(find.text('Collab'), findsOneWidget);
    expect(find.text('Alerts'), findsNothing);
    expect(find.byIcon(Icons.handshake_rounded), findsOneWidget);
    expect(find.byIcon(Icons.groups_outlined), findsOneWidget);
    expect(find.byIcon(Icons.add_rounded), findsNothing);
    await tester.tap(find.text('Collab'));
    expect(selected, 3);
  });

  testWidgets('CollabHomeScreen shows real Paid Briefs, live Creator Collabs, and hides owner tools from creators', (
    tester,
  ) async {
    final fakeBrief = AssignmentEntity(
      id: 'assign-1',
      brandId: 'brand-1',
      categoryName: 'Fashion',
      title: 'Monsoon Lookbook Reels',
      description: 'Shoot 2 vertical reels.',
      budgetType: ModuleGBudgetType.fixed,
      budgetMinMinor: 1500000,
      budgetMaxMinor: 1500000,
      currency: 'INR',
      deadline: DateTime.now().add(const Duration(days: 5)),
      isRemote: true,
      status: ModuleGAssignmentStatus.published,
      version: 1,
      createdAt: DateTime(2026, 12, 1),
      updatedAt: DateTime(2026, 12, 1),
    );
    final fakeCollab = CollabRequestEntity(
      id: 'collab-1',
      authorUserId: 'creator-2',
      author: const CollabAuthorSummary(
        userId: 'creator-2',
        displayName: 'Kavya Nair',
        roles: ['CREATOR'],
        isVerified: true,
        city: 'Mumbai',
        countryCode: 'IN',
      ),
      title: 'Editorial Film Portrait Series',
      summary: 'Team up for a golden hour film photography portfolio shoot.',
      collaborationGoal: 'Produce 10 film portraits & 2 reels',
      workMode: CollabWorkMode.inPerson,
      city: 'Mumbai',
      countryCode: 'IN',
      roles: const [
        CollabRoleRequirement(
          id: 'role-1',
          roleTitle: 'Makeup Artist',
          requiredCount: 1,
          openSlots: 1,
        ),
      ],
      status: CollabRequestStatus.published,
      createdAt: DateTime(2026, 12, 2),
      updatedAt: DateTime(2026, 12, 2),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleGRoleContextProvider.overrideWith(
            (ref) async => const UserRoleContext(
              userId: 'creator-user-1',
              roles: ['CREATOR'],
              activeRole: 'CREATOR',
              hasCreatorProfile: true,
            ),
          ),
          moduleGRemoteDataSourceProvider.overrideWithValue(
            _FakeModuleGRemoteDataSource([fakeBrief]),
          ),
          assignmentDiscoveryProvider.overrideWith(
            (ref) => AssignmentDiscoveryNotifier(
              _FakeModuleGRemoteDataSource([fakeBrief]),
              ModuleGLocalDataSource(),
            ),
          ),
          creatorCollabRepositoryProvider.overrideWithValue(
            _TestCreatorCollabRepo([fakeCollab]),
          ),
        ],
        child: const MaterialApp(home: CollabHomeScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Monsoon Lookbook Reels'), findsOneWidget);
    expect(find.text('Paid Brief'), findsOneWidget);
    expect(find.text('Apply'), findsOneWidget);
    expect(find.text('Manage'), findsNothing);
    expect(find.text('Manage Applicants'), findsNothing);
    expect(find.text('Explore'), findsNothing);
    expect(find.text('Create Paid Brief'), findsNothing);
    expect(find.text('Create Paid Assignment'), findsNothing);
    expect(find.text('Post Collaboration'), findsOneWidget);
    expect(find.text('My Applications'), findsOneWidget);

    await tester.tap(find.text('Creator Collabs'));
    await tester.pumpAndSettle();
    expect(find.text('Editorial Film Portrait Series'), findsOneWidget);
    expect(find.text('Creative Collaboration'), findsOneWidget);
    expect(find.text('Express Interest'), findsOneWidget);
  });

  testWidgets('CollabHomeScreen My Applications button never overflows on 320dp at 1.4x text scale', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 760);
    tester.view.devicePixelRatio = 1.0;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleGRoleContextProvider.overrideWith(
            (ref) async => const UserRoleContext(
              userId: 'creator-user-1',
              roles: ['CREATOR'],
              activeRole: 'CREATOR',
              hasCreatorProfile: true,
            ),
          ),
          moduleGRemoteDataSourceProvider.overrideWithValue(
            _FakeModuleGRemoteDataSource(const []),
          ),
          assignmentDiscoveryProvider.overrideWith(
            (ref) => AssignmentDiscoveryNotifier(
              _FakeModuleGRemoteDataSource(const []),
              ModuleGLocalDataSource(),
            ),
          ),
        ],
        child: MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(320, 760),
              textScaler: TextScaler.linear(1.4),
            ),
            child: const CollabHomeScreen(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Explore'), findsNothing);
    expect(find.text('Create Paid Brief'), findsNothing);
    expect(find.text('Create Paid Assignment'), findsNothing);
    expect(find.text('Post Collaboration'), findsOneWidget);
    expect(find.text('My Applications'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('PublicProfileModel.fromJson preserves 0 follower count without faking 48.5K', () {
    final model = PublicProfileModel.fromJson(const {
      'id': 'u-1',
      'userId': 'u-1',
      'name': 'Zero Follower Creator',
      'role': 'CREATOR',
      'followersCount': 0,
      'followersFormatted': '0',
    });

    expect(model.hasFollowerCount, isTrue);
    expect(model.followersCount, '0');
    expect(model.followingCountValue, isNull);
  });

  testWidgets('D10BrandPublicProfileScreen renders architectural banner fallback, circular avatar, and self guard', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleDDataSourceProvider.overrideWithValue(
            _FakeModuleDDataSource(
              const PublicProfileModel(
                id: 'brand-self',
                userId: 'brand-self',
                name: 'Studio Monochrome Agency With Very Long Company Name',
                handle: '@monochrome',
                role: 'BRAND',
                avatarUrl: '',
                coverUrl: '',
                city: 'Mumbai',
                state: 'India',
                bio: 'Agency bio',
                followersCount: '0',
                followersCountValue: 0,
                hasFollowerCount: true,
              ),
            ),
          ),
        ],
        child: const MaterialApp(
          home: D10BrandPublicProfileScreen(brandId: 'self'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Edit Brand Profile'), findsOneWidget);
    expect(find.text('Message'), findsNothing);
    expect(find.text('Save Brand'), findsNothing);
    expect(find.text('0'), findsAtLeastNWidgets(1));
    expect(find.byType(CreatorAvatarImage), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('D09CreatorPublicProfileScreen disables interactions when user is blocked', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          moduleDDataSourceProvider.overrideWithValue(
            _FakeModuleDDataSource(
              const PublicProfileModel(
                id: 'c-blocked',
                userId: 'c-blocked',
                name: 'Blocked Peer',
                handle: '@blocked',
                role: 'CREATOR',
                avatarUrl: '',
                coverUrl: '',
                city: 'Delhi',
                state: 'India',
                bio: 'Bio',
              ),
            ),
          ),
          blockedUserIdsProvider.overrideWith((ref) => {'c-blocked'}),
        ],
        child: const MaterialApp(
          home: D09CreatorPublicProfileScreen(profileId: 'c-blocked'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unblock'), findsOneWidget);
    expect(find.text('Connect'), findsNothing);
    expect(find.text('Message'), findsNothing);
  });

  testWidgets('CreatorAvatarImage renders circular ClipOval and falls back safely on invalid/missing image', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              CreatorAvatarImage(
                imageUrl: 'not-a-valid-url',
                name: 'Priya Sharma',
                size: 52,
              ),
              ProfileDiscoveryCard(
                profile: ProfileCardModel(
                  id: 'p1',
                  name: 'Kabir Sen',
                  handle: '@kabir',
                  role: 'CREATOR',
                  avatarUrl: '',
                  niche: 'Film',
                  city: 'Delhi',
                ),
                onTap: _noop,
                onConnect: _noop,
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(ClipOval), findsNWidgets(2));
    expect(find.text('PS'), findsOneWidget);
    expect(find.text('KS'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('UserAvatar falls back cleanly to initials and ? for null/undefined/empty', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Row(
            children: [
              UserAvatar(imageUrl: 'null', name: 'Nikhil Kumar', radius: 20),
              UserAvatar(imageUrl: 'undefined', name: '', radius: 20),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('NK'), findsOneWidget);
    expect(find.text('?'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('Plain-text content validators accept short non-empty inputs (1+ char)', () {
    const collabInput = CreateCollabRequestInput(
      title: 'A',
      summary: 'B',
      collaborationGoal: 'C',
      workMode: CollabWorkMode.remote,
      roles: [CollabRoleInput(roleTitle: 'D')],
    );
    expect(collabInput.validate(), isNull);
    expect(ReviewValidation.validateFeedback('Ok'), isNull);
    expect(ReviewValidation.validateReportDetails('Spam'), isNull);
  });
}

void _noop() {}
