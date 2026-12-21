import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/profile_discovery_card.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/category_grid_card.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/pop_dialogs.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d01_creator_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d02_brand_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d03_empty_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d04_notification_center_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d05_discover_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d06_search_results_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d10_brand_public_profile_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d12_recommendations_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d07_filter_bottom_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d08_sort_bottom_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d11_profile_more_options_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d13_how_matching_works_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d15_profile_quick_view_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d14_search_presearch_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/d16_connect_sent_overlay.dart';
import 'package:shared_preferences/shared_preferences.dart';

// Mock HttpOverrides to avoid NetworkImage 400 errors during widget testing
class TestHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) {
    return _MockHttpClient();
  }
}

class _MockHttpClient implements HttpClient {
  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _MockHttpClientRequest();

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async => _MockHttpClientRequest();

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpClientRequest implements HttpClientRequest {
  @override
  HttpHeaders get headers => _MockHttpHeaders();

  @override
  Future<HttpClientResponse> close() async => _MockHttpClientResponse();

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpHeaders implements HttpHeaders {
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpClientResponse implements HttpClientResponse {
  // 1x1 transparent PNG bytes
  static final List<int> _kTransparentImage = [
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
    0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41,
    0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
    0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE,
    0x42, 0x60, 0x82,
  ];

  @override
  int get statusCode => 200;

  @override
  int get contentLength => _kTransparentImage.length;

  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    return Stream<List<int>>.fromIterable([_kTransparentImage]).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    HttpOverrides.global = TestHttpOverrides();
  });

  tearDownAll(() {
    HttpOverrides.global = null;
  });

  group('Module D: Production Tests', () {
    testWidgets('ProfileDiscoveryCard renders correctly and handles button clicks without layout overflow',
        (tester) async {
      const profile = ProfileCardModel(
        id: 'c-test-01',
        name: 'Super Long Name That Might Exceed Bounds If Not Handled With Flex Ellipsis Properly',
        handle: '@superlongnametest',
        role: 'CREATOR',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
        niche: 'Fashion & Sustainable Streetwear Extra Long Tag',
        city: 'Mumbai MMR',
        deliverableTags: ['Reels', 'Lookbooks'],
        matchReasons: [
          MatchReason(label: 'Matches your niche: Fashion', icon: '⭐'),
        ],
      );

      bool connectTapped = false;
      bool cardTapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 320, // Strict narrow screen boundary test
              child: ProfileDiscoveryCard(
                profile: profile,
                onTap: () => cardTapped = true,
                onConnect: () => connectTapped = true,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Connect'), findsOneWidget);
      expect(find.text('Reels'), findsOneWidget);
      expect(find.text('Lookbooks'), findsOneWidget);

      await tester.tap(find.text('Connect'));
      await tester.pump();
      expect(connectTapped, isTrue);

      await tester.tap(find.byType(ProfileDiscoveryCard));
      await tester.pump();
      expect(cardTapped, isTrue);

      // Verify no RenderFlex errors were thrown
      expect(tester.takeException(), isNull);
    });

    testWidgets('CategoryGridCard renders pastel theme and executes onTap callback', (tester) async {
      bool tapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: CategoryGridCard(
              title: 'Fashion & Styling',
              subtitle: '1.2K Creators',
              backgroundColor: const Color(0xFFFFD64A),
              icon: Icons.checkroom_rounded,
              onTap: () => tapped = true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Fashion & Styling'), findsOneWidget);
      expect(find.text('1.2K Creators'), findsOneWidget);

      await tester.tap(find.byType(CategoryGridCard));
      await tester.pump();
      expect(tapped, isTrue);
    });

    testWidgets('PopDialogs.showQuotaPaywall displays Free-tier limit notice (SOW §17)', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showQuotaPaywall(context),
                child: const Text('Trigger Paywall'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Trigger Paywall'));
      await tester.pumpAndSettle();

      expect(find.text('Daily Outreach Limit Reached'), findsOneWidget);
      expect(find.text('Upgrade to Creator Pro (₹499/mo) →'), findsOneWidget);
    });

    testWidgets('D01CreatorHomeScreen mounts and displays dashboard sections', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
            homeDashboardProvider.overrideWith(
              (ref) => _TestHomeDashboardNotifier(
                const HomeDashboardState(
                  role: 'CREATOR',
                  displayName: 'Test Creator',
                  handle: '@testcreator',
                  city: 'Mumbai',
                  isProfileComplete: true,
                  isCompletionAvailable: true,
                  completionPercentage: 90,
                  hasRealDashboardCache: true,
                  stats: {'profileViews': 24, 'rating': 4.9, 'reviewCount': 5},
                ),
              ),
            ),
          ],
          child: MaterialApp(
            home: D01CreatorHomeScreen(
              onNavigateToNotifications: () {},
              onNavigateToChat: () {},
              onOpenProfile: (_) {},
              onApplyOpportunity: (_) {},
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Open for Collaborations'), findsOneWidget);
      expect(find.text('Rate Card'), findsOneWidget);
      expect(find.text('Portfolio'), findsOneWidget);
      expect(find.text('Payouts'), findsOneWidget);
    });

    testWidgets('D05DiscoverHomeScreen displays search input, role tabs, and category chips', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
          ],
          child: MaterialApp(
            home: D05DiscoverHomeScreen(
              onOpenProfile: (_) {},
              onOpenSearch: () {},
            ),
          ),
        ),
      );

      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(find.text('Search creators, brands & categories'), findsAtLeastNWidgets(1));
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Creators'), findsOneWidget);
      expect(find.text('Brands'), findsOneWidget);
      expect(find.text('Pros'), findsOneWidget);
      expect(find.text('All Categories'), findsOneWidget);
      expect(find.text('Fashion'), findsOneWidget);
    });

    testWidgets('POP-D01 Location Primer renders Find Creators Near You and Enable Location', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showLocationPrimer(context),
                child: const Text('Open Location Primer'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Location Primer'));
      await tester.pumpAndSettle();

      expect(find.text('Find Creators Near You'), findsOneWidget);
      expect(find.text('Enable Location'), findsOneWidget);
      expect(find.text('Not Now'), findsOneWidget);
    });

    testWidgets('POP-D03 Profile Saved dialog renders Profile Saved and handle', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showProfileSavedDialog(context, handle: '@aanya.fashion'),
                child: const Text('Open Saved Dialog'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Saved Dialog'));
      await tester.pumpAndSettle();

      expect(find.text('Profile Saved'), findsOneWidget);
      expect(find.text('Added @aanya.fashion to your saved collaborators list.'), findsOneWidget);
      expect(find.text('View Saved Profiles'), findsOneWidget);
      expect(find.text('Done'), findsOneWidget);
    });

    testWidgets('POP-D04 Block User dialog renders confirmation with target name', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showBlockUserConfirmation(context, 'Rohan Verma'),
                child: const Text('Open Block Dialog'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Block Dialog'));
      await tester.pumpAndSettle();

      expect(find.text('Block Rohan Verma?'), findsOneWidget);
      expect(find.text('Block User'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
    });

    testWidgets('POP-D05 Report Profile sheet renders moderation reasons', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showReportProfileSheet(context, 'Spammy Bot'),
                child: const Text('Open Report Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Report Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('Report Spammy Bot'), findsOneWidget);
      expect(find.text('Spam or fake profile / Bot activity'), findsOneWidget);
      expect(find.text('Off-platform payment solicitation'), findsOneWidget);
    });

    testWidgets('POP-D06 Reset Filters dialog renders confirmation message', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showResetFiltersConfirmation(context),
                child: const Text('Open Reset Dialog'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Reset Dialog'));
      await tester.pumpAndSettle();

      expect(find.text('Reset All Filters?'), findsOneWidget);
      expect(find.text('Reset'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
    });

    testWidgets('POP-D07 Offline dialog renders You\'re Offline and Retry Connection', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showOfflineDialog(context),
                child: const Text('Open Offline Dialog'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Offline Dialog'));
      await tester.pumpAndSettle();

      expect(find.text('You\'re Offline'), findsOneWidget);
      expect(find.text('Retry Connection'), findsOneWidget);
    });

    testWidgets('POP-D08 Share Profile sheet renders sharing channel icons and Copy Link', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showShareProfileSheet(
                  context,
                  name: 'Kabir Sen',
                  handle: '@kabirsen',
                ),
                child: const Text('Open Share Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Share Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('Share Profile'), findsOneWidget);
      expect(find.text('WhatsApp'), findsOneWidget);
      expect(find.text('Copy Link'), findsOneWidget);
    });

    testWidgets('D08SortBottomSheet renders all 5 sort criteria', (tester) async {
      String? selectedSort;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => D08SortBottomSheet.show(context, 'relevance').then((v) => selectedSort = v),
                child: const Text('Open Sort Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Sort Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('Sort Results By'), findsOneWidget);
      expect(find.text('Relevance (Recommended)'), findsOneWidget);
      expect(find.text('Rating: High to Low'), findsOneWidget);
      expect(find.text('Followers: High to Low'), findsOneWidget);
      expect(find.text('Most Recently Active'), findsOneWidget);
      expect(find.text('Budget: Low to High'), findsOneWidget);

      await tester.tap(find.text('Relevance (Recommended)'));
      await tester.pump();
      await tester.tap(find.text('Done'));
      await tester.pumpAndSettle();
      expect(selectedSort, equals('relevance'));
    });

    testWidgets('D11ProfileMoreOptionsSheet renders options for user handle', (tester) async {
      bool blocked = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => D11ProfileMoreOptionsSheet.show(
                  context,
                  userName: 'Sneha Patel',
                  userHandle: '@snehap',
                  userId: 'u-123',
                  onUserBlocked: () => blocked = true,
                ),
                child: const Text('Open Options Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Options Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('Options for @snehap'), findsOneWidget);
      expect(find.text('Share Profile'), findsOneWidget);
      expect(find.text('Copy Profile Link'), findsOneWidget);
      expect(find.text('Save to Shortlist'), findsOneWidget);
      expect(find.text('Block Sneha Patel'), findsOneWidget);
      expect(find.text('Report This Profile'), findsOneWidget);
      expect(blocked, isFalse);
    });

    testWidgets('D13HowMatchingWorksSheet renders all 3 SOW §13 matching pillars', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => D13HowMatchingWorksSheet.show(context),
                child: const Text('Open Matching Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Matching Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('How Matching Works'), findsOneWidget);
      expect(find.text('Category & Skill Overlap'), findsOneWidget);
      expect(find.text('City Hub Proximity'), findsOneWidget);
      expect(find.text('Verification & Reviews'), findsOneWidget);
      expect(find.text('Got it'), findsOneWidget);

      await tester.ensureVisible(find.text('Got it'));
      await tester.tap(find.text('Got it'));
      await tester.pumpAndSettle();
      expect(find.text('How Matching Works'), findsNothing);
    });

    testWidgets('D14SearchPreSearchScreen renders recent searches and suggested tags', (tester) async {
      SharedPreferences.setMockInitialValues({
        'cc_recent_searches_guest': ['Fashion Mumbai'],
      });
      String? selectedQuery;
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: D14SearchPreSearchScreen(
              onSelectQuery: (q) => selectedQuery = q,
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('RECENT SEARCHES'), findsOneWidget);
      expect(find.text('Fashion Mumbai'), findsOneWidget);
      expect(find.text('SUGGESTED SEARCHES'), findsOneWidget);
      expect(find.text('CITY SHORTCUTS'), findsOneWidget);

      await tester.tap(find.text('Fashion Mumbai'));
      await tester.pumpAndSettle();
      expect(selectedQuery, equals('Fashion Mumbai'));
    });

    testWidgets('D15ProfileQuickViewSheet renders profile preview and actions', (tester) async {
      const profile = ProfileCardModel(
        id: 'c-quick-01',
        name: 'Arjun Das',
        handle: '@arjundas',
        role: 'CREATOR',
        avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
        niche: 'Tech Reviews',
        city: 'Bengaluru',
        rating: 4.9,
        reviewCount: 32,
        bio: 'Creating deep dive tech reviews and gadget tear downs.',
        portfolioThumbnails: [
          'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=200',
        ],
      );

      bool viewFullTapped = false;
      bool connectTapped = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => D15ProfileQuickViewSheet.show(
                  context,
                  profile: profile,
                  onViewFullProfile: () => viewFullTapped = true,
                  onConnect: () => connectTapped = true,
                ),
                child: const Text('Open Quick View'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Quick View'));
      await tester.pumpAndSettle();

      expect(find.text('Arjun Das'), findsOneWidget);
      expect(find.text('@arjundas · Bengaluru'), findsOneWidget);
      expect(find.text('Full Profile'), findsOneWidget);
      expect(find.text('Connect'), findsOneWidget);

      await tester.tap(find.text('Full Profile'));
      await tester.pumpAndSettle();
      expect(viewFullTapped, isTrue);
      expect(connectTapped, isFalse);
    });

    testWidgets('POP-D09 First Connection Note Dialog renders input and 140-char counter', (tester) async {
      String? submittedNote;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () async {
                  submittedNote = await PopDialogs.showFirstConnectionNoteDialog(
                    context,
                    recipientName: 'Priya Sharma',
                  );
                },
                child: const Text('Open Note Dialog'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Note Dialog'));
      await tester.pumpAndSettle();

      expect(find.text('Connect with Priya Sharma'), findsOneWidget);
      expect(find.text('Add an optional project note'), findsOneWidget);
      expect(find.text('Skip & Send'), findsOneWidget);
      expect(find.text('Send Note'), findsOneWidget);

      await tester.enterText(find.byType(TextField), 'Loved your reels!');
      await tester.pumpAndSettle();

      await tester.tap(find.text('Send Note'));
      await tester.pumpAndSettle();

      expect(submittedNote, equals('Loved your reels!'));
    });

    testWidgets('POP-D10 Unverified Social Warning Sheet renders Code-in-Bio guidance', (tester) async {
      bool verifyTapped = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showUnverifiedSocialWarningSheet(
                  context,
                  platform: 'Instagram',
                  onVerifyNow: () => verifyTapped = true,
                ),
                child: const Text('Open Warning Sheet'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Warning Sheet'));
      await tester.pumpAndSettle();

      expect(find.text('Unverified Instagram Profile'), findsOneWidget);
      expect(find.text('Verify Now'), findsOneWidget);
      expect(find.text('Dismiss'), findsOneWidget);

      await tester.tap(find.text('Verify Now'));
      await tester.pumpAndSettle();

      expect(verifyTapped, isTrue);
    });

    testWidgets('POP-D11 Daily Search Rate Limit Notice renders anti-scraping alert', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showDailySearchRateLimitNotice(context),
                child: const Text('Open Rate Limit'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Rate Limit'));
      await tester.pumpAndSettle();

      expect(find.text('Search Rate Limit Reached'), findsOneWidget);
      expect(find.text('Understood'), findsOneWidget);

      await tester.tap(find.text('Understood'));
      await tester.pumpAndSettle();
      expect(find.text('Search Rate Limit Reached'), findsNothing);
    });

    testWidgets('POP-D12 Report Profile Multi-Step Confirmation renders evidence toggle and submit', (tester) async {
      bool reportSubmitted = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => PopDialogs.showMultiStepReportConfirmation(
                  context,
                  targetName: 'Fake User',
                  reason: 'SPAM',
                  onConfirm: (r, d, e) async {
                    reportSubmitted = true;
                  },
                ),
                child: const Text('Open Multi-Step Report'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Multi-Step Report'));
      await tester.pumpAndSettle();

      expect(find.text('Report Fake User'), findsOneWidget);
      expect(find.text('Category: SPAM'), findsOneWidget);
      expect(find.text('Attach screenshot evidence'), findsOneWidget);
      expect(find.text('Submit Report'), findsOneWidget);

      await tester.tap(find.text('Attach screenshot evidence'));
      await tester.pumpAndSettle();
      expect(find.text('Screenshot evidence attached (chat_snapshot.png)'), findsOneWidget);

      await tester.tap(find.text('Submit Report'));
      await tester.pumpAndSettle();
      expect(reportSubmitted, isTrue);
    });

    test('FilterState defaults to non-filtering values and computes active filters correctly', () {
      const defaultFilter = FilterState();
      expect(defaultFilter.minBudget, 0.0);
      expect(defaultFilter.minRating, 0.0);
      expect(defaultFilter.minFollowers, 0.0);
      expect(defaultFilter.isBudgetFiltered, isFalse);
      expect(defaultFilter.isRatingFiltered, isFalse);
      expect(defaultFilter.isFollowersFiltered, isFalse);
      expect(defaultFilter.activeFilterCount, 0);

      final customFilter = defaultFilter.copyWith(
        minBudget: 10000.0,
        minRating: 4.5,
        categories: ['Fashion'],
      );
      expect(customFilter.isBudgetFiltered, isTrue);
      expect(customFilter.isRatingFiltered, isTrue);
      expect(customFilter.activeFilterCount, 3); // 1 category + 1 budget + 1 rating
    });

    testWidgets('ProfileDiscoveryCard shows New when review count is 0', (tester) async {
      const unratedProfile = ProfileCardModel(
        id: 'unrated-01',
        name: 'Unrated Creator',
        handle: '@unrated',
        role: 'CREATOR',
        avatarUrl: '',
        niche: 'Tech',
        reviewCount: 0,
        rating: 5.0,
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: ProfileDiscoveryCard(
              profile: unratedProfile,
              onTap: () {},
              onConnect: () {},
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();
      expect(find.text('New'), findsOneWidget);
      expect(find.text(' (0)'), findsNothing);
    });

    testWidgets('D05DiscoverHomeScreen Brand View displays talent casting, tiers, and portfolio previews', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource(role: 'BRAND')),
            homeDashboardProvider.overrideWith(
              (ref) => _TestHomeDashboardNotifier(
                const HomeDashboardState(
                  role: 'BRAND',
                  displayName: 'Zara India',
                  city: 'Mumbai',
                  isProfileComplete: true,
                ),
              ),
            ),
            discoveryFeedProvider.overrideWith(
              (ref) => DiscoveryFeedNotifier(
                _TestModuleDDataSource(
                  role: 'BRAND',
                  discoverItems: const [
                    ProfileCardModel(
                      id: 'creator-1',
                      userId: 'creator-u1',
                      name: 'Priya Sharma',
                      handle: '@priya.creates',
                      role: 'CREATOR',
                      avatarUrl: '',
                      niche: 'Fashion',
                      city: 'Mumbai',
                      isVerified: true,
                      followersFormatted: '120K',
                      rating: 4.9,
                      startingRate: 8000,
                    ),
                  ],
                ),
                const FilterState(),
              ),
            ),
          ],
          child: const MaterialApp(
            home: D05DiscoverHomeScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Discover talent', findRichText: true), findsOneWidget);
      expect(find.text('Creators'), findsOneWidget);
      expect(find.text('Production Pros'), findsOneWidget);
      expect(find.text('All Tiers'), findsOneWidget);
      expect(find.text('Nano <10K'), findsOneWidget);
      expect(find.text('Micro 10–100K'), findsOneWidget);
      expect(find.text('Macro 100K+'), findsOneWidget);
      expect(find.text('View Profile'), findsOneWidget);
      expect(find.text('Invite'), findsOneWidget);
    });

    testWidgets('D02BrandHomeScreen renders brand workspace and pipeline', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource(role: 'BRAND')),
            homeDashboardProvider.overrideWith(
              (ref) => _TestHomeDashboardNotifier(
                const HomeDashboardState(
                  role: 'BRAND',
                  displayName: 'Test Brand',
                  city: 'Mumbai',
                  isProfileComplete: true,
                  isCompletionAvailable: true,
                  completionPercentage: 100,
                  hasRealDashboardCache: true,
                  stats: {'totalApplicants': 5, 'activeBriefs': 2, 'hiredCount': 1},
                ),
              ),
            ),
          ],
          child: MaterialApp(
            home: D02BrandHomeScreen(
              onNavigateToNotifications: () {},
              onNavigateToChat: () {},
              onOpenProfile: (_) {},
              onManageApplicants: (_) {},
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('+ Post Paid Brief'), findsAtLeastNWidgets(1));
      expect(find.text('APPLICANTS'), findsOneWidget);
      expect(find.text('ACTIVE BRIEFS'), findsOneWidget);
      expect(find.text('HIRED SO FAR'), findsOneWidget);
    });

    testWidgets('D03EmptyHomeScreen renders completion checklist and actions', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: D03EmptyHomeScreen(
            displayName: 'Aarav',
            completionPercentage: 40,
            isCompletionAvailable: true,
            onContinueProfileSetup: () {},
            onExploreDiscovery: () {},
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Welcome, Aarav'), findsOneWidget);
      expect(find.text('40%'), findsOneWidget);
      expect(find.text('Continue Profile Setup →'), findsOneWidget);
    });

    testWidgets('D04NotificationCenterScreen renders notifications and tabs', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
          ],
          child: const MaterialApp(
            home: D04NotificationCenterScreen(),
          ),
        ),
      );

      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(find.text('Notifications'), findsOneWidget);
      expect(find.text('Applications'), findsOneWidget);
      expect(find.text('System'), findsOneWidget);
      expect(find.text('Mark all read'), findsOneWidget);
    });

    testWidgets('D06SearchResultsScreen renders empty state when no results returned', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
          ],
          child: MaterialApp(
            home: D06SearchResultsScreen(
              initialQuery: 'NonexistentQuery',
              onOpenProfile: (_) {},
            ),
          ),
        ),
      );

      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.text('No matching profiles'), findsOneWidget);
      expect(find.text('Clear All Filters'), findsOneWidget);
    });

    testWidgets('D07FilterBottomSheet renders both filter sections and sticky Apply CTA', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: Scaffold(
              body: Builder(
                builder: (context) => ElevatedButton(
                  onPressed: () => D07FilterBottomSheet.show(context),
                  child: const Text('Open Filters'),
                ),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Filters'));
      await tester.pumpAndSettle();

      expect(find.text('Filter Creators & Brands'), findsOneWidget);
      expect(find.text('1. Role, Niche & City'), findsOneWidget);
      expect(find.text('2. Budget & Trust'), findsOneWidget);
      expect(find.text('Show Results →'), findsOneWidget);
    });

    testWidgets('D09CreatorPublicProfileScreen renders Overview, Portfolio, and Reviews tabs', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
          ],
          child: const MaterialApp(
            home: D09CreatorPublicProfileScreen(profileId: 'creator-1'),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Test Creator'), findsOneWidget);
      expect(find.text('Overview'), findsOneWidget);
      expect(find.text('Portfolio'), findsOneWidget);
      expect(find.text('Reviews'), findsOneWidget);
      expect(find.text('Connect'), findsOneWidget);
    });

    testWidgets('D10BrandPublicProfileScreen renders Briefs, About, and Reviews tabs', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource(role: 'BRAND')),
          ],
          child: const MaterialApp(
            home: D10BrandPublicProfileScreen(brandId: 'brand-1'),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Test Brand'), findsOneWidget);
      expect(find.text('About'), findsOneWidget);
      expect(find.text('Reviews'), findsOneWidget);
      expect(find.text('Message'), findsOneWidget);
    });

    testWidgets('D12RecommendationsScreen renders recommendations and How it works', (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            moduleDDataSourceProvider.overrideWithValue(_TestModuleDDataSource()),
            homeDashboardProvider.overrideWith(
              (ref) => _TestHomeDashboardNotifier(
                const HomeDashboardState(role: 'CREATOR', isProfileComplete: true),
              ),
            ),
          ],
          child: MaterialApp(
            home: D12RecommendationsScreen(onOpenProfile: (_) {}),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('How it works'), findsOneWidget);
      expect(find.text('Test Creator'), findsOneWidget);
    });

    testWidgets('D16ConnectSentOverlay renders confirmation without fake undo when onUndo is null', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: D16ConnectSentOverlay(
              handle: '@testcreator',
              targetName: 'Test Creator',
              onDismissed: () {},
            ),
          ),
        ),
      );

      await tester.pump(const Duration(milliseconds: 300));
      expect(find.text('Connection Request Sent'), findsOneWidget);
      expect(find.text('Undo request (2s)'), findsNothing);
    });

    test('ProfileCardModel and NotificationItemModel parse snake_case and camelCase contracts cleanly', () {
      final card = ProfileCardModel.fromJson({
        'id': 'p1',
        'userId': 'u1',
        'displayName': 'Test Creator',
        'handle': '@test',
        'role': 'CREATOR',
        'category': 'Fashion',
        'locationCity': 'Mumbai',
        'followersCount': 12500,
        'verified': true,
        'availableNow': true,
        'rateMin': 8000,
      });
      expect(card.name, 'Test Creator');
      expect(card.category, 'Fashion');
      expect(card.city, 'Mumbai');
      expect(card.followersFormatted, '12.5K');
      expect(card.isVerified, isTrue);
      expect(card.isAvailable, isTrue);
      expect(card.rate, '₹8000');

      final notif = NotificationItemModel.fromJson({
        'id': 'n1',
        'type': 'APPLICATION_ACCEPTED',
        'title': 'Accepted',
        'body': 'Your application was accepted.',
        'readAt': null,
        'createdAt': DateTime.now().toIso8601String(),
      });
      expect(notif.type, 'APPLICATION');
      expect(notif.isUnread, isTrue);
    });
  });
}

class _TestHomeDashboardNotifier extends HomeDashboardNotifier {
  _TestHomeDashboardNotifier(HomeDashboardState initial)
      : super(_TestModuleDDataSource(role: initial.role)) {
    state = initial;
  }

  @override
  Future<void> initDashboard() async {}

  @override
  Future<void> loadDashboard([String? targetRole, String? userId]) async {}
}

class _TestModuleDDataSource extends ModuleDRemoteDataSource {
  final String role;
  final List<ProfileCardModel> discoverItems;
  _TestModuleDDataSource({
    this.role = 'CREATOR',
    this.discoverItems = const [],
  });

  @override
  Future<Map<String, dynamic>> getHomeDashboard({String? role, String? userId}) async {
    return {
      'role': role ?? this.role,
      'completionPercentage': 90,
      'greeting': 'Welcome back',
      'stats': {
        'profileViews': 12,
        'rating': 4.8,
        'reviewCount': 4,
        'totalApplicants': 5,
        'activeBriefs': 2,
        'hiredCount': 1,
      },
      'recommendedProfiles': const [],
      'nearbyOpportunities': const [],
      'activeCampaigns': const [],
      'featuredCreators': const [],
    };
  }

  @override
  Future<List<Map<String, dynamic>>> getMyProjects() async => const [];

  @override
  Future<DiscoverPageResult> getDiscoverPaged({
    required FilterState filter,
    String? query,
    String? cursor,
    dynamic cancelToken,
  }) async {
    return DiscoverPageResult(
      items: discoverItems,
      totalCount: discoverItems.length,
    );
  }

  @override
  Future<NotificationPageResult> getNotificationsPage({
    String? cursor,
    bool unreadOnly = false,
  }) async {
    return NotificationPageResult(
      items: const [
        NotificationItemModel(
          id: 'n-1',
          title: 'Application Accepted',
          body: 'Brand accepted your application.',
          timeAgo: '5m ago',
          type: 'APPLICATION',
          isUnread: true,
        ),
      ],
      unreadCount: 1,
    );
  }

  @override
  Future<PublicProfileModel> getPublicProfile(String id, {String? roleHint}) async {
    if (role == 'BRAND' || id.startsWith('brand')) {
      return const PublicProfileModel(
        id: 'brand-1',
        userId: 'brand-1',
        name: 'Test Brand',
        handle: '@testbrand',
        role: 'BRAND',
        avatarUrl: '',
        coverUrl: '',
        isVerified: true,
        city: 'Mumbai',
        state: 'IN',
        bio: 'Test brand bio',
      );
    }
    return const PublicProfileModel(
      id: 'creator-1',
      userId: 'creator-1',
      name: 'Test Creator',
      handle: '@testcreator',
      role: 'CREATOR',
      avatarUrl: '',
      coverUrl: '',
      isVerified: true,
      city: 'Mumbai',
      state: 'IN',
      bio: 'Test creator bio',
    );
  }

  @override
  Future<List<ProfileCardModel>> getRecommendations({
    String? role,
    dynamic cancelToken,
  }) async {
    return const [
      ProfileCardModel(
        id: 'creator-1',
        userId: 'creator-1',
        name: 'Test Creator',
        handle: '@testcreator',
        role: 'CREATOR',
        avatarUrl: '',
        niche: 'Fashion',
        city: 'Mumbai',
        isVerified: true,
      ),
    ];
  }
}
