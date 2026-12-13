import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/collab_card.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/j12_radar_canvas.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/j12_radar_view.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/j13_connection_requests_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_56_say_hi_dialog.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_j01_location_primer.dart';
import 'package:creatorconnect/features/discovery/presentation/dialogs/dlg_j02_radar_gap_dialog.dart';

import 'package:creatorconnect/features/community/domain/entities/community_entities.dart';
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
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_67_post_type_picker.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_68_discard_draft_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_69_delete_post_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_70_content_hidden_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_71_hub_limit_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_72_rsvp_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_73_convert_assignment_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_74_brand_promo_quota_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_75_guidelines_sheet.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_95_safety_report_dialog.dart';
import 'package:creatorconnect/features/community/presentation/dialogs/dlg_a7_moderator_action_dialog.dart';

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
    bio: 'Professional portrait and editorial photographer working out of Noida Sector 62.',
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
    body: 'Looking for high ceilings, minimal direct glare, and loading dock access.',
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
    description: 'Join creators, photographers, editors for a sunset photo walk in Lodhi Colony.',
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
    testWidgets('CollabCard displays open to collab badge, avatar initial, and role', (tester) async {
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
    });

    testWidgets('CollabCard hides Open to Collab badge when isAvailable is false', (tester) async {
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
    });

    testWidgets('J12RadarCanvas renders concentric rings and creator markers', (tester) async {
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

    testWidgets('J12RadarView displays GPS gap notice and tapped creator card', (tester) async {
      final creators = [
        createMockProfile(id: 'c1', name: 'Rohan Joshi'),
      ];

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
        find.byWidgetPredicate((w) => w is RichText && w.text.toPlainText().contains('GPS distance not available')),
        findsOneWidget,
      );
      expect(find.text('Rohan Joshi'), findsWidgets);
      expect(find.text('👋 Say Hi'), findsOneWidget);
    });

    testWidgets('DLG-56 Say Hi message request dialog renders correctly', (tester) async {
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
      expect(find.text('Send Message Request'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('DLG-J01 Location Primer Dialog shows permission choices', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgJ01LocationPrimerDialog(),
          ),
        ),
      );

      expect(find.text('Enable Location for Radar?'), findsOneWidget);
      expect(find.text('Allow While Using App'), findsOneWidget);
      expect(find.text('Use City Only (No GPS)'), findsOneWidget);
      expect(find.text('Not Now'), findsOneWidget);
    });

    testWidgets('DLG-J02 Radar Gap Dialog explains city fallback', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgJ02RadarGapDialog(city: 'Noida'),
          ),
        ),
      );

      expect(find.text('Radar — City Mode'), findsOneWidget);
      expect(find.text('Continue with City Radar'), findsOneWidget);
      expect(find.text('Switch to Collabs List'), findsOneWidget);
    });

    testWidgets('J13 Connection Requests Screen renders received and sent tabs', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J13ConnectionRequestsScreen(),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Requests'), findsOneWidget);
      expect(find.textContaining('Received'), findsOneWidget);
      expect(find.textContaining('Sent'), findsOneWidget);
      expect(find.textContaining('Message requests only'), findsOneWidget);
    });
  });

  group('Module J: City Community Screens & Dialogs', () {
    testWidgets('J01 Community Home screen renders city hub and sections', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J01CommunityHomeScreen(),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.textContaining('Noida Hub'), findsWidgets);
      expect(find.text('+ Post'), findsOneWidget);
      expect(find.text('All Feed'), findsOneWidget);
      expect(find.text('💬 Discussions'), findsOneWidget);
    });

    testWidgets('J02 Opportunities Screen renders calls header and post action', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J02OpportunitiesScreen(city: 'Noida'),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('City Calls & Gigs'), findsOneWidget);
      expect(find.text('+ Post'), findsOneWidget);
      expect(find.text('All Calls'), findsOneWidget);
    });

    testWidgets('J03 Events Screen renders events header and chips', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J03EventsScreen(city: 'Delhi'),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('City Events & Meetups'), findsOneWidget);
      expect(find.text('All Events'), findsOneWidget);
      expect(find.text('Meetups'), findsOneWidget);
    });

    testWidgets('J04 Member Directory Screen renders truthful gap banner and fallback', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J04MemberDirectoryScreen(city: 'Bengaluru'),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Hub Member Directory'), findsOneWidget);
      expect(find.textContaining('Hub Membership Notice'), findsOneWidget);
      expect(find.text('Open Full Discovery (Bengaluru)'), findsOneWidget);
    });

    testWidgets('J05 Post Detail Screen renders post, tags, and reply composer', (tester) async {
      final post = createMockPost();

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: J05PostDetailScreen(
              postId: post.id,
              initialPost: post,
            ),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Best natural-light studios near Sector 62?'), findsOneWidget);
      expect(find.text('Ananya Sharma'), findsOneWidget);
      expect(find.text('#studio'), findsOneWidget);
      expect(find.text('Add to the discussion...'), findsOneWidget);
    });

    testWidgets('J06 Create Post Composer renders form, media gap notice, and publish button', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J06CreatePostScreen(city: 'Noida'),
          ),
        ),
      );

      expect(find.text('New Post'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
      expect(find.text('Publish'), findsOneWidget);
      expect(find.textContaining('Posting to Noida Hub'), findsOneWidget);
      expect(find.textContaining('Media Notice'), findsOneWidget);
      expect(find.text('POST TITLE'), findsOneWidget);
      expect(find.text('POST CONTENT'), findsOneWidget);
    });

    testWidgets('J07 Event Detail Screen renders date badge, location, and RSVP button', (tester) async {
      final event = createMockEvent();

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: J07EventDetailScreen(event: event),
          ),
        ),
      );

      expect(find.text('Event Details'), findsOneWidget);
      expect(find.text('Delhi Creator Meetup & Photo Walk'), findsOneWidget);
      expect(find.text('Date & Time'), findsOneWidget);
      expect(find.text('Location / Venue'), findsOneWidget);
      expect(find.text('RSVP Now'), findsOneWidget);
    });

    testWidgets('J08 Hubs Screen renders 5-hub quota card and popular hubs', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J08HubsScreen(),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Hubs & Following'), findsOneWidget);
      expect(find.text('Followed Hubs Quota'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('J10 Moderator Queue Screen renders truthful gap notice and manual tool', (tester) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: J10ModeratorQueueScreen(),
          ),
        ),
      );

      expect(find.text('Moderator Tools'), findsOneWidget);
      expect(find.textContaining('Restricted Governance Surface'), findsOneWidget);
      expect(find.textContaining('Moderator Queue API Gap'), findsOneWidget);
      expect(find.text('Manual Post Moderation'), findsOneWidget);
      expect(find.text('Launch DLG-A7 Moderation Dialog'), findsOneWidget);
    });

    testWidgets('DLG-67 Post Type Picker displays discussion, opportunity, event options', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Dlg67PostTypePicker(selectedType: CommunityPostType.discussion),
          ),
        ),
      );

      expect(find.text('Select Post Type'), findsOneWidget);
      expect(find.text('💬 Discussion'), findsOneWidget);
      expect(find.text('💼 Opportunity'), findsOneWidget);
      expect(find.text('🎉 Event'), findsOneWidget);
      expect(find.text('❓ Question'), findsOneWidget);
    });

    testWidgets('DLG-68 Discard Draft Dialog displays keep editing and discard options', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Dlg68DiscardDraftDialog(),
          ),
        ),
      );

      expect(find.text('Discard Draft?'), findsOneWidget);
      expect(find.text('Keep Editing'), findsOneWidget);
      expect(find.text('Discard'), findsOneWidget);
    });

    testWidgets('DLG-69 Delete Post Dialog displays confirmation buttons', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Dlg69DeletePostDialog(),
          ),
        ),
      );

      expect(find.text('Delete Community Post?'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
      expect(find.text('Delete Post'), findsOneWidget);
    });

    testWidgets('DLG-71 Hub Limit Dialog renders limit warning and unfollow options', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Dlg71HubLimitDialog(
              followedHubs: const ['Noida', 'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad'],
              onUnfollow: (_) {},
            ),
          ),
        ),
      );

      expect(find.text('Hub Follow Limit (5/5)'), findsOneWidget);
      expect(find.textContaining('Noida Hub'), findsOneWidget);
      expect(find.textContaining('Mumbai Hub'), findsOneWidget);
      expect(find.text('Unfollow'), findsNWidgets(5));
    });

    testWidgets('DLG-72 RSVP Dialog renders guest count options and confirm button', (tester) async {
      final event = createMockEvent();

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Dlg72RsvpDialog(
              event: event,
              onConfirmRsvp: (_) {},
              onCancelRsvp: () {},
            ),
          ),
        ),
      );

      expect(find.textContaining('RSVP —'), findsOneWidget);
      expect(find.text('Just Me'), findsOneWidget);
      expect(find.text('+1 Guest'), findsOneWidget);
      expect(find.text('+2 Guests'), findsOneWidget);
      expect(find.text('Confirm Attendance'), findsOneWidget);
    });

    testWidgets('DLG-75 Guidelines Sheet renders community standards rules', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Dlg75GuidelinesSheet(city: 'Noida'),
          ),
        ),
      );

      expect(find.textContaining('Welcome to Noida Hub!'), findsOneWidget);
      expect(find.text('1. Fair Pay'), findsOneWidget);
      expect(find.text('I Agree & Continue'), findsOneWidget);
    });

    testWidgets('DLG-95 Safety Report Dialog renders truthful reporting guidance', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Dlg95SafetyReportDialog(postId: 'post-1'),
          ),
        ),
      );

      expect(find.text('Report Content'), findsOneWidget);
      expect(find.textContaining('Community Post Report Endpoint Pending'), findsOneWidget);
      expect(find.text('Close'), findsOneWidget);
    });

    testWidgets('DLG-A7 Moderator Action Dialog renders action options and apply button', (tester) async {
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
    });
  });
}
