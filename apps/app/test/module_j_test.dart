import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_56_say_hi_dialog.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_j01_location_primer.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_j02_radar_gap_dialog.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/j12_radar_view.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/j13_connection_requests_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/collab_card.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/j12_radar_canvas.dart';

import 'package:creatorconnect/features/community/data/datasources/community_local_datasource.dart';
import 'package:creatorconnect/features/community/data/datasources/community_realtime_service.dart';
import 'package:creatorconnect/features/community/data/datasources/community_remote_datasource.dart';
import 'package:creatorconnect/features/community/domain/entities/community_entities.dart';
import 'package:creatorconnect/features/community/presentation/controllers/community_controllers.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_67_post_type_picker.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_68_discard_draft_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_69_delete_post_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_71_hub_limit_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_72_rsvp_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_75_guidelines_sheet.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_95_safety_report_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_a7_moderator_action_dialog.dart';
import 'package:creatorconnect/features/community/presentation/screens/j01_community_home_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j02_opportunities_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j03_events_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j04_member_directory_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j05_post_detail_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j06_create_post_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j07_event_detail_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j08_hubs_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j09_rules_screen.dart';
import 'package:creatorconnect/features/community/presentation/screens/j10_moderator_queue_screen.dart';
import 'package:creatorconnect/features/community/presentation/widgets/floating_plus_nav_bar.dart';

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
  Future<HttpClientRequest> openUrl(String method, Uri url) async =>
      _MockHttpClientRequest();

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
  static final List<int> _kTransparentImage = [
    0x89,
    0x50,
    0x4E,
    0x47,
    0x0D,
    0x0A,
    0x1A,
    0x0A,
    0x00,
    0x00,
    0x00,
    0x0D,
    0x49,
    0x48,
    0x44,
    0x52,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    0x00,
    0x00,
    0x01,
    0x08,
    0x06,
    0x00,
    0x00,
    0x00,
    0x1F,
    0x15,
    0xC4,
    0x89,
    0x00,
    0x00,
    0x00,
    0x0A,
    0x49,
    0x44,
    0x41,
    0x54,
    0x78,
    0x9C,
    0x63,
    0x00,
    0x01,
    0x00,
    0x00,
    0x05,
    0x00,
    0x01,
    0x0D,
    0x0A,
    0x2D,
    0xB4,
    0x00,
    0x00,
    0x00,
    0x00,
    0x49,
    0x45,
    0x4E,
    0x44,
    0xAE,
    0x42,
    0x60,
    0x82,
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

/// Lightweight fake HttpClientAdapter to test CommunityRemoteDataSource & controllers
class FakeDioAdapter implements HttpClientAdapter {
  final FutureOr<ResponseBody> Function(RequestOptions options) handler;
  final List<RequestOptions> recordedRequests = [];

  FakeDioAdapter(this.handler);

  static ResponseBody jsonResponse(dynamic data, {int statusCode = 200}) {
    return ResponseBody.fromString(
      jsonEncode(data),
      statusCode,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    recordedRequests.add(options);
    return await handler(options);
  }

  @override
  void close({bool force = false}) {}
}

Dio createFakeDio(FakeDioAdapter adapter) {
  final dio = Dio(BaseOptions(baseUrl: 'https://test.creatorconnect.local'));
  dio.httpClientAdapter = adapter;
  return dio;
}

Map<String, dynamic> _authorJson({
  String id = 'u-1',
  String name = 'Ananya Sharma',
}) => {
  'id': id,
  'name': name,
  'firstName': name.split(' ').first,
  'lastName': name.split(' ').last,
  'avatarUrl': null,
  'role': 'CREATOR',
  'isVerified': true,
  'initials': 'AS',
};

Map<String, dynamic> _communityJson({
  String id = '01940001-0000-7000-8000-000000000003',
  String slug = 'noida-creators',
  String name = 'Noida Creators',
  String city = 'Noida',
  String visibility = 'PUBLIC',
  String joinPolicy = 'OPEN',
  String viewerMembershipStatus = 'NONE',
  String? viewerRole,
  int membersCount = 12,
  int postsCount = 4,
}) => {
  'id': id,
  'slug': slug,
  'name': name,
  'description': 'Official creator and digital production community for $city.',
  'rules': 'Be respectful and tag opportunities clearly.',
  'communityType': 'CITY',
  'category': null,
  'city': city,
  'state': null,
  'country': 'IN',
  'visibility': visibility,
  'joinPolicy': joinPolicy,
  'status': 'ACTIVE',
  'isDiscoverable': true,
  'isOfficial': true,
  'coverMediaId': null,
  'coverUrl': null,
  'membersCount': membersCount,
  'postsCount': postsCount,
  'viewerMembershipStatus': viewerMembershipStatus,
  'viewerRole': viewerRole,
  'publishedAt': '2026-12-01T00:00:00.000Z',
  'archivedAt': null,
  'createdAt': '2026-12-01T00:00:00.000Z',
  'updatedAt': '2026-12-01T00:00:00.000Z',
};

Map<String, dynamic> _postJson({
  String id = '01940002-0000-7000-8000-000000000001',
  String? communityId = '01940001-0000-7000-8000-000000000003',
  String title = 'Best natural-light studios near Sector 62?',
  String body =
      'Looking for high ceilings, minimal direct glare, and loading dock access.',
  String type = 'DISCUSSION',
  int applaudsCount = 10,
  bool hasApplauded = false,
  int commentsCount = 2,
}) => {
  'id': id,
  'communityId': communityId,
  'communitySlug': 'noida-creators',
  'authorId': 'u-1',
  'author': _authorJson(),
  'type': type,
  'title': title,
  'body': body,
  'city': 'Noida',
  'tags': ['studio', 'lighting'],
  'isPinned': false,
  'status': 'ACTIVE',
  'shareUrl': 'https://creatorconnect.in/communities/noida-creators/posts/$id',
  'linkedAssignmentId': null,
  'linkedAssignment': null,
  'linkedEventId': null,
  'linkedEvent': null,
  'applaudsCount': applaudsCount,
  'hasApplauded': hasApplauded,
  'commentsCount': commentsCount,
  'editedAt': null,
  'createdAt': '2026-12-15T10:00:00.000Z',
  'updatedAt': '2026-12-15T10:00:00.000Z',
};

Map<String, dynamic> _eventJson({
  String id = '01940003-0000-7000-8000-000000000001',
  String? communityId = '01940001-0000-7000-8000-000000000003',
  String title = 'Noida Creator Mixer',
  int rsvpCount = 14,
  bool isRsvpd = false,
  String status = 'UPCOMING',
}) => {
  'id': id,
  'communityId': communityId,
  'organizerId': 'u-1',
  'organizer': _authorJson(),
  'title': title,
  'description': 'Monthly meetup for editors, photographers, and brand teams.',
  'city': 'Noida',
  'venue': 'Sector 18 Studio Loft',
  'timezone': 'Asia/Kolkata',
  'eventDate': DateTime.now().toUtc().add(const Duration(days: 7)).toIso8601String(),
  'endDate': null,
  'isOfficial': true,
  'capacity': 30,
  'rsvpCount': rsvpCount,
  'isRsvpd': isRsvpd,
  'status': status,
  'cancellationReason': null,
  'cancelledAt': null,
  'createdAt': '2026-12-15T08:00:00.000Z',
};

ProfileCardModel createMockProfile({
  String id = 'p1',
  String name = 'Aarav Mehta',
  String role = 'Photographer',
  String city = 'Noida',
  bool isVerified = true,
  bool isAvailable = true,
}) {
  return ProfileCardModel(
    id: id,
    name: name,
    handle: 'aarav_lens',
    role: role,
    avatarUrl: '',
    isVerified: isVerified,
    isOnline: true,
    niche: 'Fashion Photography',
    rating: 4.9,
    reviewCount: 38,
    startingRate: 4500,
    currency: 'INR',
    city: city,
    deliverableTags: const ['Studio Lookbook', 'Editorial', 'Portraits'],
    matchReasons: const [MatchReason(label: 'Same City Hub (Noida)')],
    completionScore: 92,
    bio:
        'Professional portrait and editorial photographer working out of Noida Sector 62.',
    portfolioThumbnails: const [],
    isAvailable: isAvailable,
  );
}

CommunityPostItem createMockPost({
  String id = 'post-1',
  String title = 'Best natural-light studios near Sector 62?',
  CommunityPostType type = CommunityPostType.discussion,
}) {
  return CommunityPostItem(
    id: id,
    communityId: '01940001-0000-7000-8000-000000000003',
    communitySlug: 'noida-creators',
    authorId: 'u-1',
    author: const CommunityAuthorSummary(
      id: 'u-1',
      name: 'Ananya Sharma',
      role: 'Fashion Stylist',
      isVerified: true,
      initials: 'AS',
    ),
    type: type,
    title: title,
    body:
        'Looking for high ceilings, minimal direct glare, and loading dock access.',
    city: 'Noida',
    tags: const ['studio', 'lighting', 'noida'],
    applaudsCount: 19,
    hasApplauded: false,
    commentsCount: 7,
    createdAt: DateTime.now().subtract(const Duration(hours: 4)),
    updatedAt: DateTime.now().subtract(const Duration(hours: 4)),
  );
}

CommunityEventItem createMockEvent({
  String id = 'ev-1',
  String title = 'Delhi Creator Meetup & Photo Walk',
  int rsvpCount = 24,
  int capacity = 30,
  bool isRsvpd = false,
}) {
  return CommunityEventItem(
    id: id,
    organizerId: 'org-1',
    organizer: const CommunityAuthorSummary(
      id: 'org-1',
      name: 'Priya Verma',
      role: 'Director',
      isVerified: true,
      initials: 'PV',
    ),
    title: title,
    description:
        'Join creators, photographers, editors for a sunset photo walk in Lodhi Colony.',
    city: 'Delhi',
    venue: 'Lodhi Art District, Gate 4',
    eventDate: DateTime.now().add(const Duration(days: 3)),
    rsvpCount: rsvpCount,
    capacity: capacity,
    isRsvpd: isRsvpd,
    createdAt: DateTime.now().subtract(const Duration(days: 1)),
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
    HttpOverrides.global = TestHttpOverrides();
  });

  group('Module J: Collabs, Radar & Connection Requests', () {
    testWidgets(
      'CollabCard displays open to collab badge, avatar initial, and role',
      (tester) async {
        final profile = createMockProfile(isAvailable: true, isVerified: true);

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: CollabCard(
                profile: profile,
                onViewProfile: () {},
                onSayHi: () {},
              ),
            ),
          ),
        );

        expect(find.text('Aarav Mehta'), findsOneWidget);
        expect(find.text('A'), findsOneWidget);
        expect(find.text('✓ PRO'), findsOneWidget);
        expect(find.text('Open to Collab'), findsOneWidget);
        expect(find.text('👋 Say Hi'), findsOneWidget);
      },
    );

    testWidgets(
      'CollabCard hides Open to Collab badge when isAvailable is false',
      (tester) async {
        final profile = createMockProfile(isAvailable: false);

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: CollabCard(
                profile: profile,
                onViewProfile: () {},
                onSayHi: () {},
              ),
            ),
          ),
        );

        expect(find.text('Open to Collab'), findsNothing);
      },
    );

    testWidgets('J12RadarCanvas renders concentric rings and creator markers', (
      tester,
    ) async {
      final creators = [
        createMockProfile(id: 'c1', name: 'Rohan Joshi'),
        createMockProfile(id: 'c2', name: 'Tanvi Shah'),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 350,
              height: 350,
              child: J12RadarCanvas(
                creators: creators,
                selectedCreator: creators.first,
                onSelectCreator: (_) {},
              ),
            ),
          ),
        ),
      );

      expect(find.byType(CustomPaint), findsWidgets);
      expect(find.text('YOU'), findsOneWidget);
      expect(find.text('RJ'), findsOneWidget);
      expect(find.text('TS'), findsOneWidget);
    });

    testWidgets(
      'J12RadarView displays GPS gap notice and tapped creator card',
      (tester) async {
        final creators = [createMockProfile(id: 'c1', name: 'Rohan Joshi')];

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: J12RadarView(
                  creators: creators,
                  city: 'Noida',
                  onOpenProfile: (_) {},
                  onSayHi: (_) {},
                  onSwitchToCollabs: () {},
                ),
              ),
            ),
          ),
        );

        expect(
          find.byWidgetPredicate(
            (w) =>
                w is RichText &&
                w.text.toPlainText().contains('GPS distance not available'),
          ),
          findsOneWidget,
        );
        expect(find.text('Rohan Joshi'), findsWidgets);
        expect(find.text('👋 Say Hi'), findsOneWidget);
      },
    );

    testWidgets('DLG-56 Say Hi message request dialog renders correctly', (
      tester,
    ) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: Scaffold(
              body: Dlg56SayHiDialog(
                recipientId: 'u-99',
                recipientName: 'Karan Mehra',
                role: 'Motion Designer',
                city: 'Mumbai',
              ),
            ),
          ),
        ),
      );

      expect(find.text('Karan Mehra'), findsOneWidget);
      expect(find.text('Say Hi to Karan'), findsOneWidget);
      expect(find.text('Send Request'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('DLG-J01 Location Primer Dialog shows permission choices', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: DlgJ01LocationPrimerDialog())),
      );

      expect(find.text('Enable Location for Radar?'), findsOneWidget);
      expect(find.text('Allow While Using App'), findsOneWidget);
      expect(find.text('Use City Only'), findsOneWidget);
      expect(find.text('Not Now'), findsOneWidget);
    });

    testWidgets('DLG-J02 Radar Gap Dialog explains city fallback', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(body: DlgJ02RadarGapDialog(city: 'Noida')),
        ),
      );

      expect(find.text('Radar — City Mode'), findsOneWidget);
      expect(find.text('Continue with City Radar'), findsOneWidget);
      expect(find.text('Switch to Collabs List'), findsOneWidget);
    });

    testWidgets(
      'J13 Connection Requests Screen renders received and sent tabs',
      (tester) async {
        await tester.pumpWidget(
          const ProviderScope(
            child: MaterialApp(home: J13ConnectionRequestsScreen()),
          ),
        );
        await tester.pump(const Duration(milliseconds: 50));

        expect(find.text('Message requests', findRichText: true), findsOneWidget);
        expect(find.textContaining('Received'), findsOneWidget);
        expect(find.textContaining('Sent'), findsOneWidget);
        expect(find.textContaining('Message requests only'), findsOneWidget);
      },
    );
  });

  group('Module J: Managed Community Screens & Dialogs', () {
    testWidgets(
      'J01 Community Home renders city hub, feed posts, and filters from backend',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [_postJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J01CommunityHomeScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Noida Creators'), findsOneWidget);
        expect(find.byIcon(Icons.search_rounded), findsOneWidget);
        expect(find.byIcon(Icons.people_outline_rounded), findsOneWidget);
        expect(find.byIcon(Icons.notifications_none_rounded), findsNothing);
        expect(find.text('Manual refresh'), findsNothing);
        expect(find.text('Member ✓'), findsNothing);
        expect(find.text('New Post'), findsOneWidget);
        expect(find.byIcon(Icons.edit_rounded), findsWidgets);
        expect(find.text('All Feed'), findsOneWidget);
        expect(
          find.text('Best natural-light studios near Sector 62?'),
          findsOneWidget,
        );

        // Tapping community members pill opens all members directory
        await tester.tap(find.byIcon(Icons.people_outline_rounded));
        await tester.pumpAndSettle();
        expect(find.byType(J04MemberDirectoryScreen), findsOneWidget);
      },
    );

    testWidgets('J01 shows retry state on network error without faking posts', (
      tester,
    ) async {
      final adapter = FakeDioAdapter((options) {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.connectionError,
        );
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
          child: const MaterialApp(home: J01CommunityHomeScreen()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets(
      'J02 Opportunities Screen renders calls header and post action',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'items': [],
            'nextCursor': null,
            'hasMore': false,
            'total': 0,
          });
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(
              home: J02OpportunitiesScreen(city: 'Noida'),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('City calls & gigs', findRichText: true), findsOneWidget);
        expect(find.text('+ Post'), findsOneWidget);
        expect(find.text('All Calls'), findsOneWidget);
        expect(find.text('Linked Briefs'), findsOneWidget);
      },
    );

    testWidgets(
      'J03 Events Screen renders events header and create event action',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'items': [_eventJson()],
            'nextCursor': null,
            'hasMore': false,
            'total': 1,
          });
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J03EventsScreen(city: 'Noida')),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('City events', findRichText: true), findsOneWidget);
        expect(find.text('+ Event'), findsOneWidget);
        expect(find.text('Noida Creator Mixer'), findsOneWidget);
        expect(find.text('RSVP Now'), findsOneWidget);
      },
    );

    testWidgets('J04 Member Directory renders real community members via API', (
      tester,
    ) async {
      final comm = ManagedCommunity.fromJson(_communityJson());
      final adapter = FakeDioAdapter((options) {
        if (options.path == '/api/v1/communities/${comm.id}/members') {
          return FakeDioAdapter.jsonResponse({
            'items': [
              {
                'membershipId': 'm-1',
                'userId': 'u-99',
                'user': _authorJson(id: 'u-99', name: 'Kabir Malhotra'),
                'role': 'MEMBER',
                'status': 'ACTIVE',
                'requestNote': null,
                'moderationReason': null,
                'joinedAt': '2026-12-10T00:00:00.000Z',
                'requestedAt': '2026-12-10T00:00:00.000Z',
              },
            ],
            'nextCursor': null,
            'hasMore': false,
            'total': 1,
          });
        }
        return FakeDioAdapter.jsonResponse({});
      });

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
          child: MaterialApp(
            home: J04MemberDirectoryScreen(city: 'Noida', community: comm),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Member Directory'), findsOneWidget);
      expect(find.text('Kabir Malhotra'), findsOneWidget);
      expect(find.text('👋 Say Hi'), findsOneWidget);
    });

    testWidgets(
      'J04 Member Directory shows honest unavailable state without managed community',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'items': [],
            'nextCursor': null,
            'hasMore': false,
            'total': 0,
          });
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(
              home: J04MemberDirectoryScreen(city: 'UnknownCity'),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text('No managed community selected for UnknownCity'),
          findsOneWidget,
        );
        expect(find.text('Browse Communities'), findsOneWidget);
      },
    );

    testWidgets(
      'J05 Post Detail renders post, threaded replies, and reply bar',
      (tester) async {
        final post = createMockPost();
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/community/posts/${post.id}') {
            return FakeDioAdapter.jsonResponse(
              _postJson(id: post.id, title: post.title),
            );
          }
          if (options.path == '/api/v1/community/posts/${post.id}/comments') {
            return FakeDioAdapter.jsonResponse({
              'items': [],
              'nextCursor': null,
              'hasMore': false,
              'total': 0,
            });
          }
          return FakeDioAdapter.jsonResponse({
            'items': [],
            'nextCursor': null,
            'hasMore': false,
          });
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: MaterialApp(
              home: J05PostDetailScreen(postId: post.id, initialPost: post),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text('Best natural-light studios near Sector 62?'),
          findsOneWidget,
        );
        expect(find.text('Ananya Sharma'), findsOneWidget);
        expect(find.text('#studio'), findsOneWidget);
        expect(find.text('Add to the discussion...'), findsOneWidget);
      },
    );

    testWidgets(
      'J06 Create Post Composer renders form, image attachment picker, and honest validation',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson(id: 'c-1')],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J06CreatePostScreen(city: 'Noida')),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('New post', findRichText: true), findsOneWidget);
        expect(find.text('Cancel'), findsOneWidget);
        expect(find.text('Publish'), findsOneWidget);
        expect(find.textContaining('Posting to '), findsOneWidget);
        expect(find.text('POST TITLE'), findsOneWidget);
        expect(find.text('POST CONTENT'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('Add Image'),
          180,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('IMAGE ATTACHMENT (OPTIONAL)'), findsOneWidget);
        expect(find.text('Add Image'), findsOneWidget);
        expect(find.textContaining('weekly calls used'), findsNothing);
      },
    );

    testWidgets(
      'J07 Event Detail Screen renders date badge, location, and RSVP button',
      (tester) async {
        final event = createMockEvent();
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/community/events/${event.id}') {
            return FakeDioAdapter.jsonResponse(
              _eventJson(
                id: event.id,
                title: event.title,
                isRsvpd: event.isRsvpd,
                rsvpCount: event.rsvpCount,
              ),
            );
          }
          return FakeDioAdapter.jsonResponse({
            'items': [_communityJson()],
            'nextCursor': null,
            'hasMore': false,
          });
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: MaterialApp(home: J07EventDetailScreen(event: event)),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Event details', findRichText: true), findsOneWidget);
        expect(find.text('Delhi Creator Meetup & Photo Walk'), findsOneWidget);
        expect(find.text('Date & Time'), findsOneWidget);
        expect(find.text('Location / Venue'), findsOneWidget);
        expect(find.text('RSVP Now'), findsOneWidget);
      },
    );

    testWidgets(
      'J08 Hubs Screen renders Managed Communities and City Topic Follows honestly',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path == '/api/v1/community/hubs/following') {
            return FakeDioAdapter.jsonResponse({
              'cities': ['Mumbai'],
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J08HubsScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('My city hubs', findRichText: true), findsOneWidget);
        expect(find.text('Managed Communities'), findsOneWidget);
        expect(find.text('Noida Creators'), findsOneWidget);
        expect(find.text('City Topic Follows'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('Mumbai City Topic'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('Mumbai City Topic'), findsOneWidget);
        expect(find.text('Follow city hub'), findsOneWidget);
      },
    );

    testWidgets(
      'J09 Rules Screen displays backend rules when ManagedCommunity is provided',
      (tester) async {
        final comm = ManagedCommunity.fromJson(_communityJson());
        final adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'items': [_communityJson()],
            'nextCursor': null,
            'hasMore': false,
          });
        });
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: MaterialApp(
              home: J09HubRulesScreen(city: 'Noida', community: comm),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Community Rules & About'), findsOneWidget);
        expect(find.text('Noida Creators'), findsOneWidget);
        expect(
          find.text('Be respectful and tag opportunities clearly.'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'J10 Moderator Queue Screen renders truthful queue gap notice and manual tool',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'items': [],
            'nextCursor': null,
            'hasMore': false,
          });
        });
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J10ModeratorQueueScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Moderator queue', findRichText: true), findsOneWidget);
        expect(
          find.textContaining('Restricted Governance Surface'),
          findsOneWidget,
        );
        expect(find.textContaining('Moderator Queue API Gap'), findsOneWidget);
        expect(find.text('Manual Post Moderation'), findsOneWidget);
        expect(find.text('Launch DLG-A7 Moderation Dialog'), findsOneWidget);
      },
    );

    testWidgets(
      'DLG-67 Post Type Picker shows discussion, opportunity, event options',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: Dlg67PostTypePicker(
                selectedType: CommunityPostType.discussion,
                allowAnnouncement: true,
              ),
            ),
          ),
        );

        expect(find.text('Select Post Type'), findsOneWidget);
        expect(find.text('💬 Discussion'), findsOneWidget);
        expect(find.text('💼 Opportunity'), findsOneWidget);
        expect(find.text('🎉 Event'), findsOneWidget);
        expect(find.text('❓ Question'), findsOneWidget);
      },
    );

    testWidgets(
      'DLG-68 Discard Draft Dialog displays keep editing and discard options',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(home: Scaffold(body: Dlg68DiscardDraftDialog())),
        );

        expect(find.text('Discard Draft?'), findsOneWidget);
        expect(find.text('Keep Editing'), findsOneWidget);
        expect(find.text('Discard'), findsOneWidget);
      },
    );

    testWidgets('DLG-69 Delete Post Dialog displays confirmation buttons', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: Dlg69DeletePostDialog())),
      );

      expect(find.text('Delete Community Post?'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
      expect(find.text('Delete Post'), findsOneWidget);
    });

    testWidgets('DLG-71 Hub Limit Dialog renders unfollow options', (
      tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Dlg71HubLimitDialog(
              followedHubs: const ['Noida', 'Mumbai', 'Delhi'],
              onUnfollow: (_) {},
            ),
          ),
        ),
      );

      expect(find.text('Hub follow limit reached'), findsOneWidget);
      expect(find.text('QUOTA REACHED · 3 OF 5'), findsOneWidget);
      expect(find.text('Unfollow'), findsNWidgets(3));
    });

    testWidgets(
      'DLG-72 RSVP Dialog confirms individual account RSVP with no fake guest count',
      (tester) async {
        final event = createMockEvent();

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: Dlg72RsvpDialog(
                event: event,
                onConfirmRsvp: () {},
                onCancelRsvp: () {},
              ),
            ),
          ),
        );

        expect(find.textContaining('RSVP —'), findsOneWidget);
        expect(find.text('Confirm Attendance'), findsOneWidget);
        expect(find.text('+1 Guest'), findsNothing);
        expect(find.text('+2 Guests'), findsNothing);
      },
    );

    testWidgets('DLG-75 Guidelines Sheet renders community rules', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(body: Dlg75GuidelinesSheet(city: 'Noida')),
        ),
      );

      expect(find.textContaining('Welcome to Noida Hub!'), findsOneWidget);
      expect(find.text('1. Fair Pay'), findsOneWidget);
      expect(find.text('I Agree & Continue'), findsOneWidget);
    });

    testWidgets(
      'DLG-95 Safety Report Dialog submits real report payload to /api/v1/reports',
      (tester) async {
        late FakeDioAdapter adapter;
        adapter = FakeDioAdapter((options) {
          return FakeDioAdapter.jsonResponse({
            'id': 'rep-1',
            'status': 'PENDING',
          }, statusCode: 201);
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: Dlg95SafetyReportDialog(
                  targetType: 'COMMUNITY_POST',
                  targetId: 'post-uuid-123',
                  targetLabel: 'Post',
                ),
              ),
            ),
          ),
        );

        expect(find.text('Report Post'), findsOneWidget);
        expect(find.text('Submit Report'), findsOneWidget);

        await tester.enterText(
          find.byType(TextField),
          'This post contains spam solicitation links.',
        );
        await tester.ensureVisible(find.text('Submit Report'));
        await tester.tap(find.text('Submit Report'));
        await tester.pumpAndSettle();

        expect(adapter.recordedRequests.length, 1);
        final req = adapter.recordedRequests.first;
        expect(req.method, 'POST');
        expect(req.path, '/api/v1/reports');
        expect(req.data['targetType'], 'COMMUNITY_POST');
        expect(req.data['targetId'], 'post-uuid-123');
        expect(req.data['category'], 'SPAM');
      },
    );

    testWidgets(
      'DLG-A7 Moderator Action Dialog renders action options and apply button',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: DlgA7ModeratorActionDialog(postId: 'post-123'),
            ),
          ),
        );

        expect(find.text('Moderator Action'), findsOneWidget);
        expect(find.text('Hide Post'), findsOneWidget);
        expect(find.text('Unhide'), findsOneWidget);
        expect(find.text('Delete'), findsOneWidget);
        expect(find.text('Execute HIDE'), findsOneWidget);
      },
    );
  });

  group('Module J: Backend API Integration, Pagination, Rollback & Isolation', () {
    test(
      'CommunityFeedNotifier loads paginated posts and appends nextCursor once',
      () async {
        final commId = '01940001-0000-7000-8000-000000000003';
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson(id: commId)],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path == '/api/v1/communities/$commId/posts') {
            final cursor = options.queryParameters['cursor'];
            if (cursor == null) {
              return FakeDioAdapter.jsonResponse({
                'items': [_postJson(id: 'post-page-1', title: 'Page 1 Post')],
                'nextCursor': 'cursor-2',
                'hasMore': true,
                'total': 2,
              });
            }
            return FakeDioAdapter.jsonResponse({
              'items': [_postJson(id: 'post-page-2', title: 'Page 2 Post')],
              'nextCursor': null,
              'hasMore': false,
              'total': 2,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        // Wait for communities and feed to load
        await container
            .read(communitiesDirectoryProvider.notifier)
            .fetchCommunities();
        await container.read(communityFeedProvider.notifier).fetchFeed();

        var feed = container.read(communityFeedProvider).value!;
        expect(feed.items.map((e) => e.id).toList(), ['post-page-1']);
        expect(feed.hasMore, true);

        // Trigger loadMore concurrently twice -> only 1 extra cursor fetch should occur
        await Future.wait([
          container.read(communityFeedProvider.notifier).loadMore(),
          container.read(communityFeedProvider.notifier).loadMore(),
        ]);

        feed = container.read(communityFeedProvider).value!;
        expect(feed.items.map((e) => e.id).toList(), [
          'post-page-1',
          'post-page-2',
        ]);
        expect(feed.hasMore, false);
        final postCalls = adapter.recordedRequests
            .where((r) => r.path == '/api/v1/communities/$commId/posts')
            .length;
        expect(postCalls, 2);
      },
    );

    test(
      'toggleApplaud reconciles with server and rolls back on failure',
      () async {
        bool shouldFail = false;
        final adapter = FakeDioAdapter((options) {
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _postJson(id: 'p-1', applaudsCount: 5, hasApplauded: false),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          if (options.path == '/api/v1/community/posts/p-1/applaud') {
            if (shouldFail) {
              throw DioException(
                requestOptions: options,
                response: Response(requestOptions: options, statusCode: 500),
              );
            }
            return FakeDioAdapter.jsonResponse({
              'postId': 'p-1',
              'applauded': true,
              'applaudsCount': 6,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(communityFeedProvider.notifier).fetchFeed();
        final resOk = await container
            .read(communityFeedProvider.notifier)
            .toggleApplaud('p-1');
        expect(resOk.ok, true);
        expect(
          container.read(communityFeedProvider).value!.items.first.hasApplauded,
          true,
        );
        expect(
          container
              .read(communityFeedProvider)
              .value!
              .items
              .first
              .applaudsCount,
          6,
        );

        // Now fail next toggle -> must roll back to applauded=true, count=6
        shouldFail = true;
        final resFail = await container
            .read(communityFeedProvider.notifier)
            .toggleApplaud('p-1');
        expect(resFail.ok, false);
        expect(resFail.error, isNotNull);
        expect(
          container.read(communityFeedProvider).value!.items.first.hasApplauded,
          true,
        );
        expect(
          container
              .read(communityFeedProvider)
              .value!
              .items
              .first
              .applaudsCount,
          6,
        );
      },
    );

    test(
      'PostDetailNotifier supports threaded replies, comment edit/delete/applaud, and author delete',
      () async {
        final adapter = FakeDioAdapter((options) {
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1') {
            return FakeDioAdapter.jsonResponse(
              _postJson(id: 'p-1', commentsCount: 0),
            );
          }
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            return FakeDioAdapter.jsonResponse({
              'items': [],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            final parentId = options.data['parentCommentId'];
            return FakeDioAdapter.jsonResponse({
              'id': parentId == null ? 'c-root' : 'c-reply',
              'postId': 'p-1',
              'parentCommentId': parentId,
              'authorId': 'u-1',
              'author': _authorJson(),
              'content': options.data['content'],
              'status': 'ACTIVE',
              'applaudsCount': 0,
              'hasApplauded': false,
              'repliesCount': 0,
              'editedAt': null,
              'createdAt': '2026-12-16T00:00:00.000Z',
            }, statusCode: 201);
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/community/comments/c-root/applaud') {
            return FakeDioAdapter.jsonResponse({
              'commentId': 'c-root',
              'applauded': true,
              'applaudsCount': 1,
            });
          }
          if (options.method == 'PATCH' &&
              options.path == '/api/v1/community/comments/c-root') {
            return FakeDioAdapter.jsonResponse({
              'id': 'c-root',
              'postId': 'p-1',
              'parentCommentId': null,
              'authorId': 'u-1',
              'author': _authorJson(),
              'content': options.data['content'],
              'status': 'ACTIVE',
              'applaudsCount': 1,
              'hasApplauded': true,
              'repliesCount': 1,
              'editedAt': '2026-12-16T01:00:00.000Z',
              'createdAt': '2026-12-16T00:00:00.000Z',
            });
          }
          if (options.method == 'DELETE' &&
              options.path == '/api/v1/community/posts/p-1') {
            return FakeDioAdapter.jsonResponse({
              'id': 'p-1',
              'status': 'DELETED',
              'deletedAt': '2026-12-16T02:00:00.000Z',
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        final notifier = container.read(postDetailProvider('p-1').notifier);
        await notifier.loadPostAndComments();

        final c1 = await notifier.addComment('Root comment');
        expect(c1.ok, true);
        final c2 = await notifier.addComment(
          'Nested reply',
          parentCommentId: 'c-root',
        );
        expect(c2.ok, true);

        final appl = await notifier.toggleCommentApplaud('c-root');
        expect(appl.ok, true);

        final edited = await notifier.editComment(
          'c-root',
          'Edited root comment',
        );
        expect(edited.ok, true);

        final detail = container.read(postDetailProvider('p-1')).value!;
        expect(detail.comments.length, 2);
        expect(detail.comments.first.content, 'Edited root comment');
        expect(detail.comments.first.applaudsCount, 1);
        expect(detail.comments.last.parentCommentId, 'c-root');

        // Delete uses real author DELETE endpoint, NOT admin moderate endpoint
        final del = await notifier.deletePost();
        expect(del.ok, true);
        expect(
          adapter.recordedRequests.any(
            (r) =>
                r.method == 'DELETE' && r.path == '/api/v1/community/posts/p-1',
          ),
          true,
        );
        expect(
          adapter.recordedRequests.any(
            (r) => r.path.contains('/admin/community/posts/'),
          ),
          false,
        );
      },
    );

    test(
      'FollowedHubsNotifier surfaces API errors instead of fabricating default cities',
      () async {
        final adapter = FakeDioAdapter((options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionError,
          );
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(followedHubsProvider.notifier).loadHubs();
        final state = container.read(followedHubsProvider);
        expect(state.hasError, true);
        expect(state.valueOrNull, isNull);
      },
    );

    test(
      'invalidateCommunitySessionProviders clears selected community and cached feeds on account switch',
      () async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _communityJson(
                  id: 'c-priv',
                  visibility: 'PRIVATE',
                  viewerMembershipStatus: 'ACTIVE',
                ),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        final comm = ManagedCommunity.fromJson(
          _communityJson(id: 'c-priv', visibility: 'PRIVATE'),
        );
        container.read(selectedCommunityProvider.notifier).state = comm;
        container.read(currentHubCityProvider.notifier).state = 'Mumbai';
        expect(container.read(selectedCommunityProvider), isNotNull);

        invalidateCommunitySessionProviders(container);

        expect(container.read(selectedCommunityProvider), isNull);
        expect(container.read(currentHubCityProvider), 'Noida');
      },
    );

    test(
      'CommunityEventsNotifier.toggleRsvp reconciles with backend status and count without fake guests',
      () async {
        final adapter = FakeDioAdapter((options) {
          if (options.method == 'GET' && options.path.endsWith('/events')) {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _eventJson(id: 'ev-1', rsvpCount: 15, isRsvpd: false),
                _eventJson(
                  id: 'ev-cancelled',
                  rsvpCount: 3,
                  isRsvpd: false,
                  status: 'CANCELLED',
                ),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/community/events/ev-1/rsvp') {
            final status = options.data['status'];
            return FakeDioAdapter.jsonResponse({
              'eventId': 'ev-1',
              'status': status,
              'rsvpCount': status == 'CONFIRMED' ? 16 : 15,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(communityEventsProvider.notifier).fetchEvents();

        final rsvpOk = await container
            .read(communityEventsProvider.notifier)
            .toggleRsvp('ev-1');
        expect(rsvpOk.ok, true);
        var ev1 = container
            .read(communityEventsProvider)
            .value!
            .items
            .firstWhere((e) => e.id == 'ev-1');
        expect(ev1.isRsvpd, true);
        expect(ev1.rsvpCount, 16);

        final cancelOk = await container
            .read(communityEventsProvider.notifier)
            .toggleRsvp('ev-1');
        expect(cancelOk.ok, true);
        ev1 = container
            .read(communityEventsProvider)
            .value!
            .items
            .firstWhere((e) => e.id == 'ev-1');
        expect(ev1.isRsvpd, false);
        expect(ev1.rsvpCount, 15);

        // Cancelled event must be blocked client-side before sending RSVP
        final cancelledRes = await container
            .read(communityEventsProvider.notifier)
            .toggleRsvp('ev-cancelled');
        expect(cancelledRes.ok, false);
        expect(
          adapter.recordedRequests.any(
            (r) => r.path.contains('/ev-cancelled/rsvp'),
          ),
          false,
        );
      },
    );

    test(
      'CommunitiesDirectoryNotifier handles OPEN join, APPROVAL_REQUIRED pending, and leave',
      () async {
        const openId = '01940001-0000-7000-8000-000000000010';
        const approvalId = '01940001-0000-7000-8000-000000000011';
        final adapter = FakeDioAdapter((options) {
          if (options.method == 'GET' &&
              options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _communityJson(
                  id: openId,
                  name: 'Open City Hub',
                  joinPolicy: 'OPEN',
                  membersCount: 10,
                ),
                _communityJson(
                  id: approvalId,
                  name: 'Vetted Guild',
                  joinPolicy: 'APPROVAL_REQUIRED',
                  membersCount: 5,
                ),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/communities/$openId/join') {
            return FakeDioAdapter.jsonResponse({
              'communityId': openId,
              'membersCount': 11,
              'membership': {
                'id': 'm-open',
                'communityId': openId,
                'userId': 'u-1',
                'role': 'MEMBER',
                'status': 'ACTIVE',
                'requestNote': null,
                'moderationReason': null,
                'joinedAt': '2026-12-16T00:00:00.000Z',
                'requestedAt': '2026-12-16T00:00:00.000Z',
              },
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/communities/$approvalId/join') {
            return FakeDioAdapter.jsonResponse({
              'communityId': approvalId,
              'membersCount': 5,
              'membership': {
                'id': 'm-pending',
                'communityId': approvalId,
                'userId': 'u-1',
                'role': 'MEMBER',
                'status': 'PENDING',
                'requestNote': 'Would love to join!',
                'moderationReason': null,
                'joinedAt': null,
                'requestedAt': '2026-12-16T00:00:00.000Z',
              },
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/communities/$openId/leave') {
            return FakeDioAdapter.jsonResponse({
              'communityId': openId,
              'membersCount': 10,
              'membership': {
                'id': 'm-open',
                'communityId': openId,
                'userId': 'u-1',
                'role': 'MEMBER',
                'status': 'LEFT',
                'requestNote': null,
                'moderationReason': null,
                'joinedAt': null,
                'requestedAt': '2026-12-16T00:00:00.000Z',
              },
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container
            .read(communitiesDirectoryProvider.notifier)
            .fetchCommunities();

        final joinOpen = await container
            .read(communitiesDirectoryProvider.notifier)
            .joinCommunity(openId);
        expect(joinOpen.ok, true);
        expect(joinOpen.status, CommunityMemberStatus.active);
        var items = container.read(communitiesDirectoryProvider).value!.items;
        expect(
          items.firstWhere((c) => c.id == openId).viewerMembershipStatus,
          CommunityMemberStatus.active,
        );
        expect(items.firstWhere((c) => c.id == openId).membersCount, 11);

        final joinApproval = await container
            .read(communitiesDirectoryProvider.notifier)
            .joinCommunity(approvalId, note: 'Would love to join!');
        expect(joinApproval.ok, true);
        expect(joinApproval.status, CommunityMemberStatus.pending);
        items = container.read(communitiesDirectoryProvider).value!.items;
        expect(
          items.firstWhere((c) => c.id == approvalId).viewerMembershipStatus,
          CommunityMemberStatus.pending,
        );
        expect(items.firstWhere((c) => c.id == approvalId).membersCount, 5);

        final leftOpen = await container
            .read(communitiesDirectoryProvider.notifier)
            .leaveCommunity(openId);
        expect(leftOpen.ok, true);
        items = container.read(communitiesDirectoryProvider).value!.items;
        expect(
          items.firstWhere((c) => c.id == openId).viewerMembershipStatus,
          CommunityMemberStatus.left,
        );
        expect(items.firstWhere((c) => c.id == openId).membersCount, 10);
      },
    );

    test(
      'Comment POST + realtime socket + refresh deduplicates by ID and keeps count exact',
      () async {
        int commentPosts = 0;
        final createdJson = {
          'id': 'c-unique-1',
          'postId': 'p-1',
          'parentCommentId': null,
          'authorId': 'u-1',
          'author': _authorJson(),
          'content': 'Single canonical reply',
          'status': 'ACTIVE',
          'applaudsCount': 0,
          'hasApplauded': false,
          'repliesCount': 0,
          'editedAt': null,
          'createdAt': '2026-12-16T10:00:00.000Z',
        };
        bool includeCreatedInGet = false;

        final adapter = FakeDioAdapter((options) async {
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1') {
            return FakeDioAdapter.jsonResponse(
              _postJson(id: 'p-1', commentsCount: includeCreatedInGet ? 1 : 0),
            );
          }
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            return FakeDioAdapter.jsonResponse({
              'items': includeCreatedInGet ? [createdJson] : [],
              'nextCursor': null,
              'hasMore': false,
              'total': includeCreatedInGet ? 1 : 0,
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            commentPosts++;
            includeCreatedInGet = true;
            await Future<void>.delayed(const Duration(milliseconds: 10));
            return FakeDioAdapter.jsonResponse(createdJson, statusCode: 201);
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
            currentCommunityUserIdProvider.overrideWithValue('u-1'),
          ],
        );
        addTearDown(container.dispose);

        final notifier = container.read(postDetailProvider('p-1').notifier);
        await notifier.loadPostAndComments();

        // Rapid duplicate submit fires only 1 POST request
        await Future.wait([
          notifier.addComment('Single canonical reply'),
          notifier.addComment('Single canonical reply'),
        ]);
        expect(commentPosts, 1);

        var detail = container.read(postDetailProvider('p-1')).value!;
        expect(detail.comments.map((c) => c.id).toList(), ['c-unique-1']);
        expect(detail.displayCommentsCount, 1);

        // Same comment arriving over Socket.IO must NOT duplicate or double-count
        notifier.applyRealtimeEvent(
          CommunityRealtimeEvent.fromSocket('community:comment:created', {
            'eventId': 'evt-c1',
            'postId': 'p-1',
            'commentId': 'c-unique-1',
            'comment': createdJson,
            'commentsCount': 1,
          }),
        );
        detail = container.read(postDetailProvider('p-1')).value!;
        expect(detail.comments.length, 1);
        expect(detail.displayCommentsCount, 1);

        // Subsequent GET refresh with includeTotal: true keeps exact count & 1 row
        await notifier.loadPostAndComments();
        detail = container.read(postDetailProvider('p-1')).value!;
        expect(detail.comments.length, 1);
        expect(detail.displayCommentsCount, 1);
      },
    );

    test(
      'Comment creation failure leaves zero optimistic comments and preserves count',
      () async {
        final adapter = FakeDioAdapter((options) {
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1') {
            return FakeDioAdapter.jsonResponse(
              _postJson(id: 'p-1', commentsCount: 2),
            );
          }
          if (options.method == 'GET' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            return FakeDioAdapter.jsonResponse({
              'items': [],
              'nextCursor': null,
              'hasMore': false,
              'total': 2,
            });
          }
          if (options.method == 'POST' &&
              options.path == '/api/v1/community/posts/p-1/comments') {
            throw DioException(
              requestOptions: options,
              response: Response(requestOptions: options, statusCode: 500),
            );
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        final notifier = container.read(postDetailProvider('p-1').notifier);
        await notifier.loadPostAndComments();

        final res = await notifier.addComment('Failing reply');
        expect(res.ok, false);
        expect(res.error, isNotNull);
        final detail = container.read(postDetailProvider('p-1')).value!;
        expect(detail.comments, isEmpty);
        expect(detail.displayCommentsCount, 2);
      },
    );

    test(
      'Realtime reaction_changed updates count without flipping current user hasApplauded',
      () async {
        final adapter = FakeDioAdapter((options) {
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _postJson(id: 'p-1', applaudsCount: 4, hasApplauded: false),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
            currentCommunityUserIdProvider.overrideWithValue('viewer-1'),
          ],
        );
        addTearDown(container.dispose);

        await container.read(communityFeedProvider.notifier).fetchFeed();

        // Reaction by ANOTHER user updates applaudsCount=5, keeps hasApplauded=false
        container
            .read(communityFeedProvider.notifier)
            .applyRealtimeEvent(
              CommunityRealtimeEvent.fromSocket(
                'community:post:reaction_changed',
                {
                  'eventId': 'evt-r1',
                  'postId': 'p-1',
                  'actorId': 'other-user-99',
                  'applaudsCount': 5,
                  'applauded': true,
                  'timestamp': '2026-12-16T12:00:00.000Z',
                },
              ),
            );

        var post = container.read(communityFeedProvider).value!.items.first;
        expect(post.applaudsCount, 5);
        expect(post.hasApplauded, false);

        // Stale older reaction timestamp must NOT overwrite newer count 5
        container
            .read(communityFeedProvider.notifier)
            .applyRealtimeEvent(
              CommunityRealtimeEvent.fromSocket(
                'community:post:reaction_changed',
                {
                  'eventId': 'evt-r0-stale',
                  'postId': 'p-1',
                  'actorId': 'other-user-99',
                  'applaudsCount': 2,
                  'applauded': false,
                  'timestamp': '2026-12-16T11:59:00.000Z',
                },
              ),
            );
        post = container.read(communityFeedProvider).value!.items.first;
        expect(post.applaudsCount, 5);
      },
    );

    test(
      'Hub/feed epoch guard discards stale slow response and isolates filtered posts',
      () async {
        final slowResponse = Completer<ResponseBody>();
        int callCount = 0;

        final adapter = FakeDioAdapter((options) async {
          if (options.path.endsWith('/posts')) {
            callCount++;
            if (callCount == 1) {
              return slowResponse.future;
            }
            return FakeDioAdapter.jsonResponse({
              'items': [
                _postJson(id: 'fast-new', title: 'Fresh Noida Feed Post'),
              ],
              'nextCursor': null,
              'hasMore': false,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        // Trigger slow initial fetch, then trigger newer forced fetch
        final slowFuture = container
            .read(communityFeedProvider.notifier)
            .fetchFeed();
        await container
            .read(communityFeedProvider.notifier)
            .fetchFeed(force: true);

        expect(
          container.read(communityFeedProvider).value!.items.first.id,
          'fast-new',
        );

        // Complete slow stale response -> MUST be discarded cleanly
        slowResponse.complete(
          FakeDioAdapter.jsonResponse({
            'items': [_postJson(id: 'stale-old', title: 'Stale Old Post')],
            'nextCursor': null,
            'hasMore': false,
          }),
        );
        await slowFuture;

        final feed = container.read(communityFeedProvider).value!;
        expect(feed.items.map((e) => e.id).toList(), ['fast-new']);

        // Mismatched city post event is ignored cleanly
        container
            .read(communityFeedProvider.notifier)
            .applyRealtimeEvent(
              CommunityRealtimeEvent.fromSocket('community:post:created', {
                'eventId': 'evt-other-city',
                'communityId': 'other-comm',
                'city': 'Mumbai',
                'post': _postJson(
                  id: 'mumbai-leak',
                  communityId: 'other-comm',
                  title: 'Mumbai Post Should Not Leak',
                )..['city'] = 'Mumbai',
              }),
            );
        expect(
          container
              .read(communityFeedProvider)
              .value!
              .items
              .any((p) => p.id == 'mumbai-leak'),
          false,
        );
      },
    );

    test(
      'FollowedHubsNotifier retains last valid hubs on transient refresh failure',
      () async {
        bool shouldFail = false;
        final adapter = FakeDioAdapter((options) {
          if (shouldFail) {
            throw DioException(
              requestOptions: options,
              type: DioExceptionType.connectionError,
            );
          }
          return FakeDioAdapter.jsonResponse({
            'cities': ['Delhi', 'Mumbai'],
          });
        });

        final container = ProviderContainer(
          overrides: [
            communityRemoteDataSourceProvider.overrideWithValue(
              CommunityRemoteDataSource(dio: createFakeDio(adapter)),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(followedHubsProvider.notifier).loadHubs();
        expect(container.read(followedHubsProvider).value, ['Delhi', 'Mumbai']);

        // Fail refresh transiently -> must keep valid hubs + set refreshError
        shouldFail = true;
        await container.read(followedHubsProvider.notifier).loadHubs();
        expect(container.read(followedHubsProvider).value, ['Delhi', 'Mumbai']);
        expect(container.read(followedHubsRefreshErrorProvider), isNotNull);
      },
    );

    test(
      'CommunityRealtimeService dedupes eventId/stale timestamps & scopes user preferences',
      () async {
        final service = CommunityRealtimeService();
        addTearDown(service.dispose);

        final received = <CommunityRealtimeEvent>[];
        final sub = service.onEvent.listen(received.add);
        addTearDown(sub.cancel);

        final inserted1 = service
            .ingestRawSocketEvent('community:post:created', {
              'eventId': 'dup-1',
              'entityId': 'p-10',
              'timestamp': '2026-12-16T12:00:00.000Z',
              'title': 'New Live Post',
            });
        final insertedDup = service
            .ingestRawSocketEvent('community:post:created', {
              'eventId': 'dup-1',
              'entityId': 'p-10',
              'timestamp': '2026-12-16T12:00:00.000Z',
              'title': 'Duplicate Delivery',
            });
        final insertedOlder = service
            .ingestRawSocketEvent('community:post:updated', {
              'eventId': 'older-1',
              'entityId': 'p-10',
              'timestamp': '2026-12-16T11:55:00.000Z',
              'title': 'Stale Out-of-Order Update',
            });

        await Future<void>.delayed(Duration.zero);
        expect(inserted1, true);
        expect(insertedDup, false);
        expect(insertedOlder, false);
        expect(received.length, 1);

        service.resetSession();

        // Account-scoped hub persistence check
        SharedPreferences.setMockInitialValues({});
        final prefs = await SharedPreferences.getInstance();
        final local = CommunityLocalDataSource(prefs: prefs);
        await local.saveSelectedHub(
          userId: 'user-a',
          communityId: 'comm-delhi',
          city: 'Delhi',
        );
        await local.saveSelectedHub(
          userId: 'user-b',
          communityId: 'comm-goa',
          city: 'Goa',
        );

        final a = await local.getSelectedHub('user-a');
        final b = await local.getSelectedHub('user-b');
        expect(a.communityId, 'comm-delhi');
        expect(a.city, 'Delhi');
        expect(b.communityId, 'comm-goa');
        expect(b.city, 'Goa');
      },
    );
  });

  group('Module J: Redesigned UI, Floating Plus, and Responsiveness', () {
    testWidgets(
      'J01 displays distinct card treatments and toggles Like independently without opening J05',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson(id: 'c-1')],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path.endsWith('/applaud')) {
            return FakeDioAdapter.jsonResponse({
              'postId': 'p-disc',
              'applauded': true,
              'applaudsCount': 10,
            });
          }
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [
                {
                  ..._postJson(
                    id: 'p-ann',
                    title: 'Winter Creator Meetup Notice',
                    type: 'ANNOUNCEMENT',
                  ),
                  'isPinned': true,
                },
                _postJson(
                  id: 'p-disc',
                  title: 'Studio lighting checklist',
                  type: 'DISCUSSION',
                ),
                {
                  ..._postJson(
                    id: 'p-opp',
                    title: 'Diwali Fashion Shoot',
                    type: 'OPPORTUNITY',
                  ),
                  'linkedAssignmentId': 'assign-1',
                  'linkedAssignment': {
                    'id': 'assign-1',
                    'title': 'Diwali Campaign Brief',
                    'budgetMin': 15000,
                    'budgetMax': 25000,
                    'currency': 'INR',
                  },
                },
              ],
              'nextCursor': null,
              'hasMore': false,
              'total': 3,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J01CommunityHomeScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('PINNED'), findsOneWidget);
        expect(find.text('OFFICIAL ANNOUNCEMENT'), findsOneWidget);
        expect(find.text('Studio lighting checklist'), findsOneWidget);

        // Tap Like on discussion post -> calls /applaud and stays on J01
        final likeFinder = find.byIcon(Icons.favorite_border_rounded).at(1);
        await tester.ensureVisible(likeFinder);
        await tester.pumpAndSettle();
        await tester.tap(likeFinder);
        await tester.pumpAndSettle();

        expect(find.byType(J05PostDetailScreen), findsNothing);
        expect(
          adapter.recordedRequests.any((r) => r.path.endsWith('/applaud')),
          true,
        );

        await tester.scrollUntilVisible(
          find.text('₹15,000 – ₹25,000'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('₹15,000 – ₹25,000'), findsOneWidget);
        expect(find.text('View Opportunity'), findsOneWidget);
      },
    );

    testWidgets(
      'J05 preserves comment text on submission failure and stays usable with keyboard insets',
      (tester) async {
        final post = createMockPost(id: 'post-fail');
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/community/posts/${post.id}' &&
              options.method == 'GET') {
            return FakeDioAdapter.jsonResponse(_postJson(id: post.id));
          }
          if (options.path == '/api/v1/community/posts/${post.id}/comments' &&
              options.method == 'GET') {
            return FakeDioAdapter.jsonResponse({
              'items': [],
              'nextCursor': null,
              'hasMore': false,
              'total': 0,
            });
          }
          if (options.path == '/api/v1/community/posts/${post.id}/comments' &&
              options.method == 'POST') {
            throw DioException(
              requestOptions: options,
              type: DioExceptionType.connectionError,
            );
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: MediaQuery(
              data: const MediaQueryData(
                size: Size(360, 740),
                viewInsets: EdgeInsets.only(bottom: 260),
              ),
              child: MaterialApp(
                home: J05PostDetailScreen(postId: post.id, initialPost: post),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        const draft = 'Check Sector 63 Studio White!';
        await tester.enterText(find.byType(TextField).last, draft);
        await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
        await tester.pumpAndSettle();

        // Draft must remain preserved after failed request.
        expect(find.text(draft), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'FloatingPlusBottomNavBar renders 5 slots (+ -> Community) and fits 320/360/390/430dp + large text without overflow',
      (tester) async {
        var plusTapped = false;
        final widths = [320.0, 360.0, 390.0, 430.0];

        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        for (final width in widths) {
          tester.view.physicalSize = Size(width, 760);
          tester.view.devicePixelRatio = 1.0;

          await tester.pumpWidget(
            MaterialApp(
              home: MediaQuery(
                data: MediaQueryData(
                  size: Size(width, 760),
                  textScaler: TextScaler.linear(width <= 320 ? 1.35 : 1.5),
                ),
                child: Scaffold(
                  body: const SizedBox.expand(),
                  bottomNavigationBar: FloatingPlusBottomNavBar(
                    currentIndex: 2,
                    unreadAlertsCount: 4,
                    onSelectTab: (_) {},
                    onTapPlus: () {},
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          expect(find.text('Home'), findsOneWidget);
          expect(find.text('Discover'), findsOneWidget);
          expect(find.text('Collab'), findsOneWidget);
          expect(find.text('Profile'), findsOneWidget);
          expect(find.bySemanticsLabel('Community'), findsOneWidget);
          expect(find.byIcon(Icons.groups_rounded), findsOneWidget);
          expect(find.byIcon(Icons.add_rounded), findsNothing);
          expect(tester.takeException(), isNull);
        }

        // Verify tapping '+' invokes Community entry callback on 360dp viewport
        tester.view.physicalSize = const Size(360, 760);
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: const SizedBox.expand(),
              bottomNavigationBar: FloatingPlusBottomNavBar(
                currentIndex: 0,
                onSelectTab: (_) {},
                onTapPlus: () {
                  plusTapped = true;
                },
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.bySemanticsLabel('Community'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 250));
        await tester.pump(const Duration(milliseconds: 250));

        expect(plusTapped, isTrue);
      },
    );

    testWidgets(
      'Module J screens (J01, J02, J03, J05, J06, J07, J08, J10, J12, J13) render with zero overflow across 320/360/390/430dp + 1.4x text scale',
      (tester) async {
        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [_communityJson(id: 'c-1')],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path == '/api/v1/community/hubs/following') {
            return FakeDioAdapter.jsonResponse({
              'cities': ['Noida', 'Delhi'],
            });
          }
          if (options.path.endsWith('/events')) {
            return FakeDioAdapter.jsonResponse({
              'items': [_eventJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          if (options.path == '/api/v1/community/posts/post-1') {
            return FakeDioAdapter.jsonResponse(_postJson(id: 'post-1'));
          }
          if (options.path == '/api/v1/community/posts/post-1/comments') {
            return FakeDioAdapter.jsonResponse({
              'items': [],
              'nextCursor': null,
              'hasMore': false,
              'total': 0,
            });
          }
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [
                _postJson(id: 'p-1', type: 'DISCUSSION'),
                {
                  ..._postJson(id: 'p-2', type: 'OPPORTUNITY'),
                  'linkedAssignmentId': 'a-1',
                  'linkedAssignment': {
                    'id': 'a-1',
                    'title': 'Festive Reels Shoot',
                    'budgetMin': 20000,
                    'budgetMax': 20000,
                    'currency': 'INR',
                  },
                },
              ],
              'nextCursor': null,
              'hasMore': false,
              'total': 2,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        final samplePost = createMockPost(id: 'post-1');
        final sampleEvent = createMockEvent();
        final sampleCreators = [createMockProfile(id: 'c1', name: 'Rohan Joshi')];
        final screens = <Widget>[
          const J01CommunityHomeScreen(),
          const J02OpportunitiesScreen(city: 'Noida'),
          const J03EventsScreen(city: 'Noida'),
          J05PostDetailScreen(postId: samplePost.id, initialPost: samplePost),
          const J06CreatePostScreen(city: 'Noida'),
          J07EventDetailScreen(event: sampleEvent),
          const J08HubsScreen(),
          const J10ModeratorQueueScreen(),
          Scaffold(
            body: SingleChildScrollView(
              child: J12RadarView(
                creators: sampleCreators,
                city: 'Noida',
                onOpenProfile: (_) {},
                onSayHi: (_) {},
                onSwitchToCollabs: () {},
              ),
            ),
          ),
          const J13ConnectionRequestsScreen(),
        ];

        for (final width in const [320.0, 360.0, 390.0, 430.0]) {
          tester.view.physicalSize = Size(width, 720);
          tester.view.devicePixelRatio = 1.0;

          for (final screen in screens) {
            await tester.pumpWidget(
              ProviderScope(
                overrides: [
                  communityRemoteDataSourceProvider.overrideWithValue(
                    CommunityRemoteDataSource(dio: createFakeDio(adapter)),
                  ),
                ],
                child: MaterialApp(
                  home: MediaQuery(
                    data: MediaQueryData(
                      size: Size(width, 720),
                      textScaler: const TextScaler.linear(1.4),
                    ),
                    child: screen,
                  ),
                ),
              ),
            );
            await tester.pump();
            await tester.pump(const Duration(milliseconds: 200));
            await tester.pump(const Duration(milliseconds: 200));
            expect(
              tester.takeException(),
              isNull,
              reason: 'Overflow on ${screen.runtimeType} at width=$width',
            );
          }
        }
      },
    );

    test(
      'CommunityScope.fromString resolves pan-india and creatorconnect-india as national and parses owner/badge metadata',
      () {
        expect(
          CommunityScope.fromString(null, slug: 'pan-india'),
          CommunityScope.national,
        );
        expect(
          CommunityScope.fromString(null, slug: 'creatorconnect-india'),
          CommunityScope.national,
        );
        expect(
          CommunityScope.fromString('NATIONAL'),
          CommunityScope.national,
        );
        expect(CommunityScope.fromString('LOCAL'), CommunityScope.local);

        expect(
          CommunityAuthorBadge.fromNullableString('OWNER'),
          CommunityAuthorBadge.owner,
        );
        expect(
          CommunityAuthorBadge.fromNullableString('ADMIN'),
          CommunityAuthorBadge.admin,
        );
        expect(
          CommunityAuthorBadge.fromNullableString('MODERATOR'),
          CommunityAuthorBadge.moderator,
        );
        expect(CommunityAuthorBadge.fromNullableString(null), isNull);

        final json = {
          ..._communityJson(
            id: 'comm-pan-india',
            slug: 'pan-india',
            name: 'PAN India',
            city: 'All India',
            membersCount: 42,
            viewerMembershipStatus: 'NONE',
          ),
          'scope': 'NATIONAL',
          'owner': {
            'id': 'admin-1',
            'name': 'Anjana Ops',
            'badgeLabel': 'OWNER',
          },
        };
        final panIndia = ManagedCommunity.fromJson(json);
        expect(panIndia.isNational, isTrue);
        expect(panIndia.owner?.name, 'Anjana Ops');
        expect(panIndia.membersCount, 42);
      },
    );

    testWidgets(
      'J01 shows centered PAN India Join Dialog when viewerMembershipStatus is NONE and closes after join',
      (tester) async {
        var joinCalls = 0;
        final panIndiaJson = {
          ..._communityJson(
            id: 'comm-pan-india',
            slug: 'pan-india',
            name: 'PAN India',
            city: 'All India',
            membersCount: 42,
            viewerMembershipStatus: 'NONE',
          ),
          'scope': 'NATIONAL',
          'owner': {
            'id': 'admin-1',
            'name': 'Anjana Ops',
            'badgeLabel': 'OWNER',
          },
        };

        final adapter = FakeDioAdapter((options) {
          if (options.path == '/api/v1/communities') {
            return FakeDioAdapter.jsonResponse({
              'items': [panIndiaJson, _communityJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 2,
            });
          }
          if (options.path == '/api/v1/communities/comm-pan-india/join' &&
              options.method == 'POST') {
            joinCalls += 1;
            return FakeDioAdapter.jsonResponse({
              'communityId': 'comm-pan-india',
              'membership': {
                'id': 'mem-1',
                'communityId': 'comm-pan-india',
                'userId': 'u-viewer',
                'role': 'MEMBER',
                'status': 'ACTIVE',
                'joinedAt': '2026-12-27T00:00:00.000Z',
              },
              'membersCount': 43,
            });
          }
          if (options.path.endsWith('/posts')) {
            return FakeDioAdapter.jsonResponse({
              'items': [_postJson()],
              'nextCursor': null,
              'hasMore': false,
              'total': 1,
            });
          }
          return FakeDioAdapter.jsonResponse({});
        });

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              communityRemoteDataSourceProvider.overrideWithValue(
                CommunityRemoteDataSource(dio: createFakeDio(adapter)),
              ),
            ],
            child: const MaterialApp(home: J01CommunityHomeScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Join PAN India Community'), findsOneWidget);
        expect(find.text('Admin / Owner: Anjana Ops'), findsOneWidget);
        expect(find.text('Join PAN India'), findsOneWidget);
        expect(find.text('Maybe later'), findsOneWidget);

        await tester.tap(find.text('Join PAN India'));
        await tester.pumpAndSettle();

        expect(joinCalls, 1);
        expect(find.text('Join PAN India Community'), findsNothing);
      },
    );

    testWidgets(
      'J01 hides centered Join Dialog when PAN India status is PENDING or BANNED and shows Pending banner when PENDING',
      (tester) async {
        for (final status in const ['PENDING', 'BANNED']) {
          final panIndiaJson = {
            ..._communityJson(
              id: 'comm-pan-india',
              slug: 'pan-india',
              name: 'PAN India',
              city: 'All India',
              membersCount: 42,
              viewerMembershipStatus: status,
            ),
            'scope': 'NATIONAL',
          };

          final adapter = FakeDioAdapter((options) {
            if (options.path == '/api/v1/communities') {
              return FakeDioAdapter.jsonResponse({
                'items': [panIndiaJson],
                'nextCursor': null,
                'hasMore': false,
                'total': 1,
              });
            }
            if (options.path.endsWith('/posts')) {
              return FakeDioAdapter.jsonResponse({
                'items': [_postJson()],
                'nextCursor': null,
                'hasMore': false,
                'total': 1,
              });
            }
            return FakeDioAdapter.jsonResponse({});
          });

          await tester.pumpWidget(
            ProviderScope(
              overrides: [
                communityRemoteDataSourceProvider.overrideWithValue(
                  CommunityRemoteDataSource(dio: createFakeDio(adapter)),
                ),
              ],
              child: const MaterialApp(home: J01CommunityHomeScreen()),
            ),
          );
          await tester.pumpAndSettle();

          expect(
            find.text('Join PAN India Community'),
            findsNothing,
            reason: 'Should not prompt dialog when status=$status',
          );
          if (status == 'PENDING') {
            expect(
              find.textContaining('Request Pending Approval'),
              findsOneWidget,
            );
          }
        }
      },
    );
  });
}
