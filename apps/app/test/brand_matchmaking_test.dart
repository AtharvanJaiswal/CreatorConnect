import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/features/brand_matchmaking/data/repositories/matchmaking_repository.dart';
import 'package:creatorconnect/features/brand_matchmaking/data/services/discovery_query_builder.dart';
import 'package:creatorconnect/features/brand_matchmaking/data/services/matchmaking_ranking_service.dart';
import 'package:creatorconnect/features/brand_matchmaking/data/services/natural_language_query_parser.dart';
import 'package:creatorconnect/features/brand_matchmaking/data/services/voice_input_service.dart';
import 'package:creatorconnect/features/brand_matchmaking/domain/entities/creator_match.dart';
import 'package:creatorconnect/features/brand_matchmaking/domain/entities/search_requirements.dart';
import 'package:creatorconnect/features/brand_matchmaking/presentation/controllers/matchmaking_controller.dart';
import 'package:creatorconnect/features/brand_matchmaking/presentation/screens/ai01_matchmaking_screen.dart';
import 'package:creatorconnect/features/brand_matchmaking/presentation/screens/ai02_voice_input_sheet.dart';
import 'package:creatorconnect/features/brand_matchmaking/presentation/screens/ai10_compare_creators_screen.dart';
import 'package:creatorconnect/features/community/presentation/widgets/floating_plus_nav_bar.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/module_g/domain/entities/module_g_entities.dart';
import 'package:creatorconnect/features/module_g/presentation/controllers/module_g_controllers.dart';

class _FakeMatchmakingRepository implements MatchmakingRepository {
  DiscoveryQuery? lastQuery;
  List<ProfileCardModel> cardsToReturn;
  Map<String, PublicProfileModel> profilesById;
  final List<SavedCreatorRecord> _saved = [];
  final List<ShortlistCollection> _lists = [];
  final Map<String, List<SearchHistoryEntry>> _history = {};

  _FakeMatchmakingRepository({
    this.cardsToReturn = const [],
    this.profilesById = const {},
  });

  @override
  Future<DiscoverySearchFetchResult> fetchCandidates({
    required SearchRequirements requirements,
    CancelToken? cancelToken,
  }) async {
    final q = DiscoveryQueryBuilder.build(requirements);
    lastQuery = q;
    return DiscoverySearchFetchResult(
      cards: cardsToReturn,
      query: q,
      totalFromApi: cardsToReturn.length,
    );
  }

  @override
  Future<Map<String, PublicProfileModel>> enrichTopCandidates({
    required List<ProfileCardModel> candidates,
    required SearchRequirements requirements,
    required String ownerUserId,
    int maxToEnrich = 12,
    CancelToken? cancelToken,
  }) async {
    return profilesById;
  }

  @override
  Future<PublicProfileModel?> fetchPublicProfile(
    String userIdOrProfileId, {
    String? ownerUserId,
    String? roleHint,
  }) async {
    return profilesById[userIdOrProfileId];
  }

  @override
  Future<List<SavedCreatorRecord>> getSavedCreators() async => List.from(_saved);

  @override
  Future<bool> saveCreator(String creatorUserId) async {
    if (!_saved.any((c) => c.userId == creatorUserId)) {
      _saved.add(SavedCreatorRecord(userId: creatorUserId, name: 'Saved Creator'));
    }
    return true;
  }

  @override
  Future<bool> unsaveCreator(String creatorUserId) async {
    _saved.removeWhere((c) => c.userId == creatorUserId);
    return true;
  }

  @override
  Future<List<ShortlistCollection>> getShortlists() async => List.from(_lists);

  @override
  Future<ShortlistCollection?> createShortlist({
    required String name,
    String? description,
  }) async {
    final created = ShortlistCollection(id: 'sl-${_lists.length + 1}', name: name);
    _lists.add(created);
    return created;
  }

  @override
  Future<bool> addCreatorToShortlist({
    required String shortlistId,
    required String creatorUserId,
    String? note,
  }) async => true;

  @override
  Future<bool> removeCreatorFromShortlist({
    required String shortlistId,
    required String creatorUserId,
  }) async => true;

  @override
  Future<bool> deleteShortlist(String shortlistId) async {
    _lists.removeWhere((s) => s.id == shortlistId);
    return true;
  }

  @override
  Future<List<SearchHistoryEntry>> loadSearchHistory(String ownerUserId) async {
    return _history[ownerUserId] ?? const [];
  }

  @override
  Future<void> saveSearchHistoryEntry(SearchHistoryEntry entry) async {
    final list = List<SearchHistoryEntry>.from(_history[entry.ownerUserId] ?? []);
    list.insert(0, entry);
    _history[entry.ownerUserId] = list;
  }

  @override
  Future<void> renameSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
    required String newTitle,
  }) async {}

  @override
  Future<void> deleteSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
  }) async {}

  @override
  void clearSessionCache() {}
}

class _FakeVoiceInputService implements VoiceInputService {
  VoicePermissionStatus permissionStatus;
  static const String _defaultTranscript =
      'Find 5 tech creators in Greater Noida with 10K YouTube subscribers';

  _FakeVoiceInputService({
    this.permissionStatus = VoicePermissionStatus.denied,
  });

  @override
  Future<VoicePermissionStatus> checkPermission() async => permissionStatus;

  @override
  Future<VoicePermissionStatus> requestPermission() async => permissionStatus;

  @override
  Future<bool> initialize({
    void Function(String status)? onStatus,
    void Function(String error)? onError,
  }) async => true;

  @override
  Future<void> startListening({
    required void Function(String transcript, bool isFinal) onResult,
    String localeId = 'en_IN',
  }) async {
    onResult(_defaultTranscript, true);
  }

  @override
  Future<void> stopListening() async {}

  @override
  Future<void> cancelListening() async {}

  @override
  Future<bool> openSystemSettings() async => true;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('NaturalLanguageQueryParser', () {
    test('parses Greater Noida smartphone YouTube brief accurately', () {
      const prompt =
          'Find 6 technology creators in Greater Noida with around 10K YouTube subscribers who review smartphones. My budget is ₹15,000 per creator.';
      final parsed = NaturalLanguageQueryParser.parse(prompt);

      expect(parsed.validationError, isNull);
      expect(parsed.requirements.resultCount, 6);
      expect(parsed.requirements.role, 'CREATOR');
      expect(parsed.requirements.category, 'Technology');
      expect(parsed.requirements.city, 'Greater Noida');
      expect(parsed.requirements.cityLevel, RequirementLevel.required);
      expect(
        parsed.requirements.platforms,
        contains(SocialPlatformTarget.youtube),
      );
      expect(parsed.requirements.audience?.mode, AudienceMode.approximate);
      expect(parsed.requirements.audience?.target, 10000);
      expect(parsed.requirements.audience?.effectiveMin, 7500);
      expect(parsed.requirements.audience?.effectiveMax, 12500);
      expect(parsed.requirements.budget?.maxAmount, 15000);
      expect(parsed.requirements.budget?.unit, RateUnit.perCreator);
      expect(parsed.requirements.budget?.needsUnitClarification, isFalse);
      expect(
        parsed.requirements.contentKeywords,
        containsAll(['smartphones', 'reviews']),
      );
    });

    test('distinguishes Greater Noida vs near Greater Noida', () {
      final nearParsed = NaturalLanguageQueryParser.parse(
        'Find 4 fashion creators near Greater Noida on Instagram Reels',
      );
      expect(nearParsed.requirements.city, 'Greater Noida');
      expect(nearParsed.requirements.cityLevel, RequirementLevel.preferred);
      expect(
        nearParsed.requirements.platforms,
        contains(SocialPlatformTarget.instagram),
      );
    });

    test('supports written English numbers, ranges, and minimum/maximum modes', () {
      final p1 = NaturalLanguageQueryParser.parse(
        'Need five beauty creators in Mumbai with at least 25K Instagram followers under ₹12,000 per reel',
      );
      expect(p1.requirements.resultCount, 5);
      expect(p1.requirements.category, 'Beauty');
      expect(p1.requirements.audience?.mode, AudienceMode.minimum);
      expect(p1.requirements.audience?.min, 25000);
      expect(p1.requirements.budget?.unit, RateUnit.perReel);

      final p2 = NaturalLanguageQueryParser.parse(
        'Show fitness creators in Pune with 10K to 50K followers under ₹20,000 total budget',
      );
      expect(p2.requirements.audience?.mode, AudienceMode.range);
      expect(p2.requirements.audience?.min, 10000);
      expect(p2.requirements.audience?.max, 50000);
      expect(p2.requirements.budget?.unit, RateUnit.totalBudget);
    });

    test('flags ambiguous multi-creator budget and unsupported filters honestly', () {
      final p = NaturalLanguageQueryParser.parse(
        'Find 6 tech creators in Noida with ₹60,000 budget, 5% engagement rate, Hindi speaking',
      );
      expect(p.requirements.budget?.needsUnitClarification, isTrue);
      expect(p.clarificationQuestions, isNotEmpty);
      expect(p.unsupportedRequirements.length, greaterThanOrEqualTo(2));
    });

    test('rejects empty, gibberish, and zero-count inputs safely', () {
      expect(NaturalLanguageQueryParser.parse('').validationError, isNotNull);
      expect(NaturalLanguageQueryParser.parse('???!!!').validationError, isNotNull);
      expect(
        NaturalLanguageQueryParser.parse('Find 0 tech creators').validationError,
        isNotNull,
      );
    });

    test('merges conversational refinements while preserving context', () {
      final base = NaturalLanguageQueryParser.parse(
        'Find 6 tech creators in Greater Noida with around 10K YouTube subscribers under ₹15,000 per creator',
      ).requirements;

      final step1 = NaturalLanguageQueryParser.applyRefinement(
        base,
        'Only show creators who also make Instagram reels',
      );
      expect(step1.requirements.category, 'Technology');
      expect(step1.requirements.city, 'Greater Noida');
      expect(
        step1.requirements.platforms,
        containsAll([
          SocialPlatformTarget.youtube,
          SocialPlatformTarget.instagram,
        ]),
      );

      final step2 = NaturalLanguageQueryParser.applyRefinement(
        step1.requirements,
        'Show only 3',
      );
      expect(step2.requirements.resultCount, 3);
      expect(step2.requirements.category, 'Technology');

      final step3 = NaturalLanguageQueryParser.applyRefinement(
        step2.requirements,
        'Remove location filter',
      );
      expect(step3.requirements.city, isNull);
    });
  });

  group('DiscoveryQueryBuilder & Ranking', () {
    test('sends only backend-verified params and omits preferred city', () {
      final nearReq = const SearchRequirements(
        resultCount: 6,
        role: 'CREATOR',
        category: 'Technology',
        city: 'Greater Noida',
        cityLevel: RequirementLevel.preferred,
        platforms: [SocialPlatformTarget.youtube],
        audience: AudiencePreference(target: 10000),
        budget: BudgetPreference(maxAmount: 15000, unit: RateUnit.perCreator),
        requireVerified: true,
      );
      final query = DiscoveryQueryBuilder.build(nearReq).toQueryParameters();
      expect(query['role'], 'CREATOR');
      expect(query['category'], 'Technology');
      expect(query['verifiedOnly'], true);
      expect(query['maxRate'], 15000);
      expect(query.containsKey('city'), isFalse);
      expect(query.containsKey('minFollowers'), isFalse);
      expect(query.containsKey('platform'), isFalse);
      expect(query.containsKey('q'), isFalse);
    });

    test('ranks exact city & platform & price match above neighboring mismatches and never fabricates missing fields', () {
      final req = NaturalLanguageQueryParser.parse(
        'Find 6 tech creators in Greater Noida with around 10K YouTube subscribers who review smartphones under ₹15,000 per creator',
      ).requirements;

      const c1 = ProfileCardModel(
        id: 'u1',
        userId: 'u1',
        name: 'Aarav Tech',
        handle: '@aaravtech',
        role: 'CREATOR',
        avatarUrl: '',
        isVerified: true,
        niche: 'Technology',
        rating: 4.9,
        reviewCount: 12,
        startingRate: 12000,
        city: 'Greater Noida',
        bio: 'Smartphone reviews and unboxings',
      );
      const c2 = ProfileCardModel(
        id: 'u2',
        userId: 'u2',
        name: 'Noida Gadget',
        handle: '@noidagadget',
        role: 'CREATOR',
        avatarUrl: '',
        isVerified: false,
        niche: 'Technology',
        startingRate: 0, // Missing rate -> Quote required
        city: 'Noida',
      );

      final profiles = {
        'u1': const PublicProfileModel(
          id: 'u1',
          userId: 'u1',
          name: 'Aarav Tech',
          handle: '@aaravtech',
          role: 'CREATOR',
          avatarUrl: '',
          coverUrl: '',
          isVerified: true,
          city: 'Greater Noida',
          state: 'UP',
          bio: 'Smartphone reviews',
          rating: 4.9,
          reviewCount: 12,
          socialLinks: [
            {
              'platform': 'YOUTUBE',
              'followersCount': 10800,
              'followersFormatted': '10.8K',
              'isVerified': true,
            },
          ],
          portfolioItems: [
            {'id': 'p1', 'title': 'Phone Review'},
          ],
        ),
        'u2': const PublicProfileModel(
          id: 'u2',
          userId: 'u2',
          name: 'Noida Gadget',
          handle: '@noidagadget',
          role: 'CREATOR',
          avatarUrl: '',
          coverUrl: '',
          isVerified: false,
          city: 'Noida',
          state: 'UP',
          bio: 'Gadget vlogs',
          socialLinks: [],
        ),
      };

      final ranked = MatchmakingRankingService.rank(
        cards: const [c2, c1],
        enrichedProfiles: profiles,
        req: req,
      );

      expect(ranked.primaryMatches.length, 1);
      expect(ranked.primaryMatches.first.userId, 'u1');
      expect(ranked.primaryMatches.first.priceInfo.displayLabel, contains('12,000'));
      expect(ranked.potentialMatches.length, 1);
      expect(ranked.potentialMatches.first.userId, 'u2');
      expect(ranked.potentialMatches.first.priceInfo.displayLabel, 'Quote required');
      expect(ranked.potentialMatches.first.audienceMetrics, isEmpty);
    });
  });

  group('User-scoped Search History Storage', () {
    test('isolates history entries cleanly per ownerUserId', () async {
      SharedPreferences.setMockInitialValues({});
      final repo = MatchmakingRepositoryImpl();
      final now = DateTime.now();

      await repo.saveSearchHistoryEntry(
        SearchHistoryEntry(
          id: 'h1',
          ownerUserId: 'brand-a',
          title: 'Tech Greater Noida',
          prompt: 'Tech creators in Greater Noida',
          requirements: const SearchRequirements(),
          requestedCount: 6,
          createdAt: now,
          updatedAt: now,
        ),
      );

      final brandA = await repo.loadSearchHistory('brand-a');
      final brandB = await repo.loadSearchHistory('brand-b');
      expect(brandA.length, 1);
      expect(brandB, isEmpty);
    });
  });

  group('UI Widgets & Navigation', () {
    testWidgets('Brand bottom nav renders Home, Discover, Matchmaking, Community, Profile without Collab', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            bottomNavigationBar: FloatingPlusBottomNavBar(
              currentIndex: 2,
              isBrandMode: true,
              onSelectTab: (_) {},
              onTapPlus: () {},
            ),
          ),
        ),
      );

      expect(find.text('Home'), findsOneWidget);
      expect(find.text('Discover'), findsOneWidget);
      expect(find.text('Matchmaking'), findsOneWidget);
      expect(find.text('Community'), findsOneWidget);
      expect(find.text('Profile'), findsOneWidget);
      expect(find.text('Collab'), findsNothing);
    });

    testWidgets('Creator-only user is blocked from Brand Matchmaking screen', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'creator-1',
                roles: ['CREATOR'],
                activeRole: 'CREATOR',
              ),
            ),
          ],
          child: const MaterialApp(home: MatchmakingRootScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Brand Account Required'), findsOneWidget);
    });

    testWidgets('Brand runs NL search inline, toggles Why this match, compares, and renders cleanly on 320px at 1.4x text scale', (tester) async {
      final fakeRepo = _FakeMatchmakingRepository(
        cardsToReturn: const [
          ProfileCardModel(
            id: 'c1',
            userId: 'c1',
            name: 'Riya Verma',
            handle: '@riyatech',
            role: 'CREATOR',
            avatarUrl: '',
            isVerified: true,
            niche: 'Technology',
            rating: 4.8,
            reviewCount: 9,
            startingRate: 13500,
            city: 'Greater Noida',
            bio: 'Smartphone unboxings & camera reviews',
          ),
          ProfileCardModel(
            id: 'c2',
            userId: 'c2',
            name: 'Kabir Sharma',
            handle: '@kabirreviews',
            role: 'CREATOR',
            avatarUrl: '',
            isVerified: true,
            niche: 'Technology',
            rating: 4.6,
            reviewCount: 5,
            startingRate: 14500,
            city: 'Greater Noida',
            bio: 'Tech YouTube & Reels creator',
          ),
        ],
        profilesById: const {
          'c1': PublicProfileModel(
            id: 'c1',
            userId: 'c1',
            name: 'Riya Verma',
            handle: '@riyatech',
            role: 'CREATOR',
            avatarUrl: '',
            coverUrl: '',
            isVerified: true,
            city: 'Greater Noida',
            state: 'UP',
            bio: 'Smartphone unboxings & camera reviews',
            rating: 4.8,
            reviewCount: 9,
            socialLinks: [
              {
                'platform': 'YOUTUBE',
                'followersCount': 10200,
                'followersFormatted': '10.2K',
                'isVerified': true,
              },
            ],
            portfolioItems: [
              {'id': 'p1', 'title': 'Phone Camera Test'},
            ],
          ),
          'c2': PublicProfileModel(
            id: 'c2',
            userId: 'c2',
            name: 'Kabir Sharma',
            handle: '@kabirreviews',
            role: 'CREATOR',
            avatarUrl: '',
            coverUrl: '',
            isVerified: true,
            city: 'Greater Noida',
            state: 'UP',
            bio: 'Tech YouTube & Reels creator',
            rating: 4.6,
            reviewCount: 5,
            socialLinks: [
              {
                'platform': 'YOUTUBE',
                'followersCount': 11400,
                'followersFormatted': '11.4K',
                'isVerified': false,
              },
            ],
          ),
        },
      );

      tester.view.physicalSize = const Size(320, 780);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleGRoleContextProvider.overrideWith(
              (ref) async => const UserRoleContext(
                userId: 'brand-1',
                roles: ['BRAND'],
                activeRole: 'BRAND',
                brandProfileId: 'bp-1',
              ),
            ),
            matchmakingRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: MediaQuery(
            data: const MediaQueryData(
              size: Size(320, 780),
              textScaler: TextScaler.linear(1.4),
            ),
            child: const MaterialApp(home: MatchmakingRootScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Root has NO back arrow
      expect(find.byIcon(Icons.arrow_back), findsNothing);
      expect(find.text('AI Matchmaking'), findsOneWidget);
      expect(find.text('Find your perfect creators'), findsOneWidget);

      // Tap count 5 chip & enter prompt
      await tester.enterText(
        find.byType(TextField).first,
        'Find 6 tech creators in Greater Noida with around 10K YouTube subscribers under ₹15,000 per creator',
      );
      await tester.pump();
      await tester.tap(find.byTooltip('Search creators'));
      await tester.pumpAndSettle();

      expect(find.text('Creator Matches (2)'), findsOneWidget);
      expect(find.text('Riya Verma'), findsOneWidget);
      expect(find.text('Kabir Sharma'), findsOneWidget);
      expect(find.text('10.2K subscribers'), findsOneWidget);

      // Scroll & expand "Why this match?" on first card
      final whyFinder = find.text('Why this match?').first;
      await tester.ensureVisible(whyFinder);
      await tester.pumpAndSettle();
      await tester.tap(whyFinder);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Technology creator matches brief niche'),
        findsWidgets,
      );

      // Select both creators for comparison -> tap Compare
      // Note: tapping the first button changes its tooltip to "Remove from comparison",
      // so the second creator's button becomes the next `.first` with "Select for comparison".
      final firstCompareBtn = find.byTooltip('Select for comparison').first;
      await tester.ensureVisible(firstCompareBtn);
      await tester.pumpAndSettle();
      await tester.tap(firstCompareBtn);
      await tester.pumpAndSettle();

      final secondCompareBtn = find.byTooltip('Select for comparison').first;
      await tester.ensureVisible(secondCompareBtn);
      await tester.pumpAndSettle();
      await tester.tap(secondCompareBtn);
      await tester.pumpAndSettle();
      expect(find.text('2 selected'), findsOneWidget);

      await tester.tap(find.text('Compare'));
      await tester.pumpAndSettle();
      expect(find.byType(Ai10CompareCreatorsScreen), findsOneWidget);
      expect(find.text('Compare Creators'), findsOneWidget);
    });

    testWidgets('Voice input sheet handles permission rationale, transcript, and denial cleanly', (tester) async {
      final voiceFake = _FakeVoiceInputService(
        permissionStatus: VoicePermissionStatus.denied,
      );

      String? returnedTranscript;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [voiceInputServiceProvider.overrideWithValue(voiceFake)],
          child: MaterialApp(
            home: Builder(
              builder: (ctx) => Scaffold(
                body: Center(
                  child: ElevatedButton(
                    onPressed: () async {
                      returnedTranscript = await Ai02VoiceInputSheet.show(ctx);
                    },
                    child: const Text('Open Mic'),
                  ),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Mic'));
      await tester.pumpAndSettle();
      expect(find.text('Allow microphone access?'), findsOneWidget);

      // Now grant when user taps Allow & Speak
      voiceFake.permissionStatus = VoicePermissionStatus.granted;
      await tester.tap(find.text('Allow & Speak'));
      await tester.pumpAndSettle();
      expect(find.text('Use transcript'), findsOneWidget);

      await tester.tap(find.text('Use transcript'));
      await tester.pumpAndSettle();
      expect(
        returnedTranscript,
        'Find 5 tech creators in Greater Noida with 10K YouTube subscribers',
      );
    });
  });
}
