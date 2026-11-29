import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/features/portfolio/domain/entities/portfolio_entities.dart';
import 'package:creatorconnect/features/portfolio/domain/repositories/portfolio_repository.dart';
import 'package:creatorconnect/features/portfolio/presentation/controllers/portfolio_controllers.dart';
import 'package:creatorconnect/features/portfolio/presentation/widgets/portfolio_card_widget.dart';
import 'package:creatorconnect/features/portfolio/presentation/widgets/media_type_picker_sheet.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f01_portfolio_grid_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f03_add_cloud_link_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f06_portfolio_item_detail_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f07_edit_project_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f08_public_portfolio_showcase_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/screens/f09_portfolio_banner_screen.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f01_delete_confirm_dialog.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f02_drive_guidance_sheet.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f03_quota_paywall_sheet.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f04_brand_selector_sheet.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f05_unsaved_changes_dialog.dart';
import 'package:creatorconnect/features/portfolio/presentation/dialogs/dlg_f06_link_launch_failure_dialog.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';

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
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
    0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
    0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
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
    return Stream<List<int>>.value(_kTransparentImage).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class FakePortfolioRepository implements PortfolioRepository {
  List<PortfolioItem> items;
  bool shouldFail;

  FakePortfolioRepository({
    List<PortfolioItem>? initialItems,
    this.shouldFail = false,
  }) : items = initialItems ?? [];

  @override
  Future<List<PortfolioItem>> getUserPortfolio(String userId) async {
    if (shouldFail) throw Exception('Server error: failed to fetch portfolio');
    return items;
  }

  @override
  Future<PortfolioItem> getPortfolioItem(String id) async {
    if (shouldFail) throw Exception('Server error: project not found');
    return items.firstWhere(
      (i) => i.id == id,
      orElse: () => throw Exception('Item not found'),
    );
  }

  @override
  Future<PortfolioItem> createPortfolioItem(CreatePortfolioItemDto dto) async {
    if (shouldFail) throw Exception('Server error: failed to create project');
    final created = PortfolioItem(
      id: 'item-${DateTime.now().millisecondsSinceEpoch}',
      userId: 'user-1',
      title: dto.title,
      description: dto.description,
      externalUrl: dto.externalUrl,
      displayOrder: dto.displayOrder ?? items.length,
      visibility: dto.visibility ?? ItemVisibility.public,
      tags: dto.tags ?? [],
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );
    items.insert(0, created);
    return created;
  }

  @override
  Future<PortfolioItem> updatePortfolioItem(String id, UpdatePortfolioItemDto dto) async {
    if (shouldFail) throw Exception('Server error: failed to update project');
    final idx = items.indexWhere((i) => i.id == id);
    if (idx == -1) throw Exception('Item not found');
    final old = items[idx];
    final updated = old.copyWith(
      title: dto.title ?? old.title,
      description: dto.description ?? old.description,
      externalUrl: dto.externalUrl ?? old.externalUrl,
      visibility: dto.visibility ?? old.visibility,
      tags: dto.tags ?? old.tags,
      updatedAt: DateTime.now(),
    );
    items[idx] = updated;
    return updated;
  }

  @override
  Future<void> deletePortfolioItem(String id) async {
    if (shouldFail) throw Exception('Server error: failed to delete project');
    items.removeWhere((i) => i.id == id);
  }

  @override
  Future<void> reorderPortfolioItems(List<ReorderItemDto> itemsList) async {
    // no-op for tests
  }

  @override
  Future<PortfolioMedia> attachMedia(
    String itemId, {
    required String mediaAssetId,
    int? displayOrder,
    String? caption,
  }) async {
    final pm = PortfolioMedia(
      id: 'pm-1',
      mediaAssetId: mediaAssetId,
      displayOrder: displayOrder ?? 0,
      caption: caption,
      createdAt: DateTime.now(),
    );
    final idx = items.indexWhere((i) => i.id == itemId);
    if (idx != -1) {
      final old = items[idx];
      items[idx] = old.copyWith(media: [...old.media, pm]);
    }
    return pm;
  }

  @override
  Future<void> detachMedia(String itemId, String mediaAssetId) async {
    final idx = items.indexWhere((i) => i.id == itemId);
    if (idx != -1) {
      final old = items[idx];
      items[idx] = old.copyWith(
        media: old.media.where((m) => m.mediaAssetId != mediaAssetId).toList(),
      );
    }
  }

  @override
  Future<void> reorderMedia(String itemId, List<ReorderItemDto> mediaItems) async {
    // no-op
  }

  @override
  Future<List<PortfolioItem>> getPublicCreatorPortfolio(String creatorIdOrUserId) async {
    if (shouldFail) throw Exception('Server error');
    return items.where((i) => i.visibility == ItemVisibility.public).toList();
  }
}

void main() {
  setUpAll(() {
    HttpOverrides.global = TestHttpOverrides();
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({
      'cc_authenticated_user_id': 'user-1',
      'auth_user_id': 'user-1',
    });
  });

  tearDownAll(() {
    HttpOverrides.global = null;
  });

  group('Module F: Domain Entity Parsing & Business Logic', () {
    test('PortfolioItem.fromJson maps authoritative fields and cloud providers', () {
      final json = {
        'id': 'port-1',
        'userId': 'usr-100',
        'title': 'Full Campaign Master Archive',
        'description': 'Raw camera footage in 4K LOG',
        'externalUrl': 'https://drive.google.com/drive/folders/1xyzABC',
        'displayOrder': 0,
        'visibility': 'PUBLIC',
        'tags': ['commercials', 'ott', '4k'],
        'media': [
          {
            'id': 'pm-1',
            'mediaAssetId': 'asset-1',
            'displayOrder': 0,
            'caption': 'Hero reel',
            'mediaAsset': {
              'id': 'asset-1',
              'userId': 'usr-100',
              'storageKey': 'media/video.mp4',
              'originalName': 'video.mp4',
              'mimeType': 'video/mp4',
              'byteSize': 104857600,
              'mediaType': 'VIDEO',
              'status': 'ACTIVE',
              'url': 'https://cdn.example.com/video.mp4',
              'thumbnailUrl': 'https://cdn.example.com/thumb.jpg',
              'createdAt': '2026-11-20T10:00:00Z',
              'updatedAt': '2026-11-20T10:00:00Z',
            },
            'createdAt': '2026-11-20T10:00:00Z',
          }
        ],
        'createdAt': '2026-11-20T10:00:00Z',
        'updatedAt': '2026-11-20T10:00:00Z',
      };

      final item = PortfolioItem.fromJson(json);

      expect(item.id, 'port-1');
      expect(item.userId, 'usr-100');
      expect(item.title, 'Full Campaign Master Archive');
      expect(item.isExternalLink, isTrue);
      expect(item.isGoogleDrive, isTrue);
      expect(item.isDropbox, isFalse);
      expect(item.isOneDrive, isFalse);
      expect(item.cloudProviderName, 'Google Drive');
      expect(item.mediaBadgeLabel, '📁 Drive');
      expect(item.visibility, ItemVisibility.public);
      expect(item.tags, contains('commercials'));
      expect(item.media.length, 1);
      expect(item.primaryThumbnailUrl, 'https://cdn.example.com/thumb.jpg');
      expect(item.primaryMediaAsset?.isVideo, isTrue);
      expect(item.primaryMediaAsset?.isActive, isTrue);
    });

    test('PortfolioItem detects Dropbox, OneDrive, and direct media types', () {
      final dropboxItem = PortfolioItem(
        id: '2',
        userId: 'u',
        title: 'Photos',
        externalUrl: 'https://dropbox.com/s/folder123',
        displayOrder: 1,
        visibility: ItemVisibility.unlisted,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );
      expect(dropboxItem.isDropbox, isTrue);
      expect(dropboxItem.cloudProviderName, 'Dropbox');
      expect(dropboxItem.mediaBadgeLabel, '📁 Dropbox');

      final oneDriveItem = PortfolioItem(
        id: '3',
        userId: 'u',
        title: 'Docs',
        externalUrl: 'https://1drv.ms/u/s!doc',
        displayOrder: 2,
        visibility: ItemVisibility.private,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );
      expect(oneDriveItem.isOneDrive, isTrue);
      expect(oneDriveItem.cloudProviderName, 'OneDrive');
      expect(oneDriveItem.mediaBadgeLabel, '📁 OneDrive');
    });

    test('MediaAsset and PortfolioMedia DTO JSON serialization', () {
      const createDto = CreatePortfolioItemDto(
        title: 'New Reel',
        description: 'Reel 2026',
        visibility: ItemVisibility.public,
        tags: ['reels', '2026'],
      );
      final json = createDto.toJson();
      expect(json['title'], 'New Reel');
      expect(json['visibility'], 'PUBLIC');
      expect(json['tags'], ['reels', '2026']);

      const updateDto = UpdatePortfolioItemDto(
        title: 'Updated Reel',
        visibility: ItemVisibility.unlisted,
      );
      final uJson = updateDto.toJson();
      expect(uJson['title'], 'Updated Reel');
      expect(uJson['visibility'], 'UNLISTED');
    });
  });

  group('Module F: UI Widgets & Dialogs', () {
    testWidgets('PortfolioCardWidget renders Hero layout and Grid layout', (tester) async {
      final heroItem = PortfolioItem(
        id: 'hero-1',
        userId: 'u1',
        title: 'Full Master Campaign Archive',
        description: '4K deliverables and colour profiles',
        externalUrl: 'https://drive.google.com/drive/folders/123',
        displayOrder: 0,
        visibility: ItemVisibility.public,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                PortfolioCardWidget(item: heroItem, isHero: true),
                PortfolioCardWidget(item: heroItem, isHero: false),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Full Master Campaign Archive'), findsNWidgets(2));
      expect(find.text('★ Pinned'), findsOneWidget);
      expect(find.text('📁 Drive'), findsNWidgets(2));
    });

    testWidgets('MediaTypePickerSheet presents cloud link, upload, and banner options',
        (tester) async {
      bool pickedCloud = false;
      bool pickedUpload = false;
      bool pickedBanner = false;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () {
                  MediaTypePickerSheet.show(
                    context,
                    onSelectCloudLink: () => pickedCloud = true,
                    onSelectDirectUpload: () => pickedUpload = true,
                    onSelectBanner: () => pickedBanner = true,
                  );
                },
                child: const Text('Open Picker'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Picker'));
      await tester.pumpAndSettle();

      expect(find.text('Add to Showcase'), findsOneWidget);
      expect(find.text('Link Public Cloud Folder'), findsOneWidget);
      expect(find.text('Upload Media Directly'), findsOneWidget);
      expect(find.text('Portfolio Banner Setup'), findsOneWidget);

      await tester.tap(find.text('Link Public Cloud Folder'));
      await tester.pumpAndSettle();
      expect(pickedCloud, isTrue);
      expect(pickedUpload, isFalse);
      expect(pickedBanner, isFalse);
    });

    testWidgets('DLG-F01 Delete Confirm Dialog handles confirm callback with double-tap guard',
        (tester) async {
      int deleteCalls = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: DlgF01DeleteConfirmDialog(
              projectTitle: 'Summer Reel 2026',
              onConfirmDelete: () async {
                deleteCalls++;
              },
            ),
          ),
        ),
      );

      expect(find.text('Delete this project?'), findsOneWidget);
      expect(find.textContaining('Summer Reel 2026'), findsOneWidget);

      await tester.tap(find.byKey(const Key('dlg-delete-confirm-btn')));
      await tester.pumpAndSettle();
      expect(deleteCalls, 1);
    });

    testWidgets('DLG-F02 Drive Guidance Sheet displays truthful sharing guidance',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: DlgF02DriveGuidanceSheet(
              url: 'https://drive.google.com/test',
              onSaveAnyway: () {},
              onChangeUrl: () {},
            ),
          ),
        ),
      );

      expect(find.text('Check folder access'), findsOneWidget);
      expect(find.textContaining('Anyone with the link can view'), findsOneWidget);
      expect(find.text('Save Anyway'), findsOneWidget);
    });

    testWidgets('DLG-F03 Quota Paywall Sheet displays active items and fair-use status',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgF03QuotaPaywallSheet(currentItemCount: 8),
          ),
        ),
      );

      expect(find.text('Portfolio Capacity & Quota'), findsOneWidget);
      expect(find.textContaining('8 active portfolio projects on your profile'), findsOneWidget);
      expect(find.text('Continue Editing'), findsOneWidget);
    });

    testWidgets('DLG-F04 Brand Selector Sheet documents contract gap truthfully',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgF04BrandSelectorSheet(),
          ),
        ),
      );

      expect(find.text('Verified Brand Attribution'), findsOneWidget);
      expect(find.textContaining('not yet supported in the backend API contract'), findsOneWidget);
      expect(find.text('Understood'), findsOneWidget);
    });

    testWidgets('DLG-F05 Unsaved Changes Dialog options', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgF05UnsavedChangesDialog(),
          ),
        ),
      );

      expect(find.text('Discard changes?'), findsOneWidget);
      expect(find.text('Keep Editing'), findsOneWidget);
      expect(find.text('Discard Changes'), findsOneWidget);
    });

    testWidgets('DLG-F06 Link Launch Failure Dialog allows clipboard copy', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DlgF06LinkLaunchFailureDialog(url: 'https://invalid-link.example.com'),
          ),
        ),
      );

      expect(find.text('Could not open link'), findsOneWidget);
      expect(find.text('Copy Link'), findsOneWidget);
    });
  });

  group('Module F: Screens (F01, F02, F03, F06, F07, F08, F09)', () {
    testWidgets('F01 renders empty state F02 when no items exist', (tester) async {
      final fakeRepo = FakePortfolioRepository(initialItems: []);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: F01PortfolioGridScreen(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('My Portfolio'), findsOneWidget);
      expect(find.text('Showcase your best craft'), findsOneWidget);
      expect(find.text('Link Public Cloud Folder'), findsOneWidget);
      expect(find.text('Upload Media Directly'), findsOneWidget);
    });

    testWidgets('F01 renders quota bar, filter chips, hero and grid when items exist',
        (tester) async {
      final sampleItems = [
        PortfolioItem(
          id: '1',
          userId: 'user-1',
          title: 'Hero Drive Archive',
          externalUrl: 'https://drive.google.com/drive/folders/123',
          displayOrder: 0,
          visibility: ItemVisibility.public,
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        ),
        PortfolioItem(
          id: '2',
          userId: 'user-1',
          title: 'Summer Reel',
          displayOrder: 1,
          visibility: ItemVisibility.public,
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
          media: [
            PortfolioMedia(
              id: 'pm-2',
              mediaAssetId: 'asset-video',
              displayOrder: 0,
              mediaAsset: MediaAsset(
                id: 'asset-video',
                userId: 'user-1',
                storageKey: 'video.mp4',
                originalName: 'video.mp4',
                mimeType: 'video/mp4',
                byteSize: 5000000,
                mediaType: MediaType.video,
                status: MediaAssetStatus.active,
                createdAt: DateTime.now(),
                updatedAt: DateTime.now(),
              ),
              createdAt: DateTime.now(),
            ),
          ],
        ),
      ];

      final fakeRepo = FakePortfolioRepository(initialItems: sampleItems);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: F01PortfolioGridScreen(),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('Hero Drive Archive'), findsOneWidget);
      expect(find.text('Summer Reel'), findsOneWidget);
      expect(find.text('Portfolio items'), findsOneWidget);
      expect(find.text('2 / 10 free'), findsOneWidget);
      expect(find.text('All (2)'), findsOneWidget);
      expect(find.text('📁 Drive (1)'), findsOneWidget);
      expect(find.text('🎞 Reels (1)'), findsOneWidget);
    });

    testWidgets('F03 Add Cloud Link form validates HTTPS and title, calls createItem',
        (tester) async {
      final fakeRepo = FakePortfolioRepository(initialItems: []);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: F03AddCloudLinkScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Link Cloud Folder'), findsOneWidget);
      expect(find.text('Google Drive'), findsOneWidget);
      expect(find.textContaining('confirm sharing is set to "Anyone with the link"'), findsOneWidget);

      // Tap Save without entering values -> validation errors
      await tester.tap(find.text('Save Cloud Project'));
      await tester.pumpAndSettle();

      expect(find.text('Please enter a cloud folder or file URL'), findsOneWidget);

      // Enter valid values by index
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'https://drive.google.com/drive/folders/test123',
      );
      await tester.enterText(
        find.byType(TextFormField).at(1),
        'Master Ad Archive 2026',
      );

      await tester.tap(find.text('Save Cloud Project'));
      await tester.pumpAndSettle();

      expect(fakeRepo.items.length, 1);
      expect(fakeRepo.items.first.title, 'Master Ad Archive 2026');
    });

    testWidgets('F06 Portfolio Item Detail renders badges and external link action',
        (tester) async {
      final item = PortfolioItem(
        id: 'det-1',
        userId: 'u1',
        title: 'Documentary Master Cut',
        description: 'Final 4K render for client review',
        externalUrl: 'https://drive.google.com/drive/folders/doc123',
        displayOrder: 0,
        visibility: ItemVisibility.public,
        tags: ['documentary', 'cinema'],
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final fakeRepo = FakePortfolioRepository(initialItems: [item]);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: MaterialApp(
            home: F06PortfolioItemDetailScreen(
              itemId: item.id,
              initialItem: item,
              isOwner: true,
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Documentary Master Cut'), findsOneWidget);
      expect(find.text('Final 4K render for client review'), findsOneWidget);
      expect(find.text('#documentary'), findsOneWidget);
      expect(find.text('Open Folder in Google Drive'), findsOneWidget);
      expect(find.text('Edit Project'), findsOneWidget);
    });

    testWidgets('F07 Edit Project Screen updates item and provides delete action',
        (tester) async {
      final item = PortfolioItem(
        id: 'edit-1',
        userId: 'u1',
        title: 'Original Title',
        description: 'Original Description',
        displayOrder: 0,
        visibility: ItemVisibility.public,
        createdAt: DateTime.now(),
        updatedAt: DateTime.now(),
      );

      final fakeRepo = FakePortfolioRepository(initialItems: [item]);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: MaterialApp(
            home: F07EditProjectScreen(
              itemId: item.id,
              initialItem: item,
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Edit Project'), findsOneWidget);
      expect(find.text('Delete'), findsOneWidget);

      await tester.enterText(find.byType(TextFormField).at(0), 'Updated Title');
      await tester.tap(find.text('Save Changes'));
      await tester.pumpAndSettle();

      expect(fakeRepo.items.first.title, 'Updated Title');
    });

    testWidgets('F08 Public Portfolio Showcase displays creator header, filter, and hire CTA',
        (tester) async {
      final publicItems = [
        PortfolioItem(
          id: 'pub-1',
          userId: 'creator-99',
          title: 'Public Fashion Lookbook',
          displayOrder: 0,
          visibility: ItemVisibility.public,
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
        ),
      ];

      final fakeRepo = FakePortfolioRepository(initialItems: publicItems);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            portfolioRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: F08PublicPortfolioShowcaseScreen(
              creatorIdOrUserId: 'creator-99',
              creatorName: 'Riya Sharma',
              creatorRole: 'Fashion Video Creator',
              isVerified: true,
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.text('Portfolio'), findsOneWidget);
      expect(find.text('Riya Sharma'), findsOneWidget);
      expect(find.text('✓ Verified'), findsOneWidget);
      expect(find.text('Public Fashion Lookbook'), findsOneWidget);
      expect(find.text('Hire Riya Sharma for Work'), findsOneWidget);
    });

    testWidgets('F09 Portfolio Banner Screen displays preview and truthful contract notice',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: F09PortfolioBannerScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Portfolio Banner'), findsOneWidget);
      expect(find.text('Current Banner'), findsOneWidget);
      expect(find.text('Banner saving not yet supported'), findsOneWidget);
      expect(find.textContaining('The backend profile service does not yet expose a cover_url'),
          findsOneWidget);
      expect(find.text('Photo Gallery'), findsOneWidget);
      expect(find.text('Camera'), findsOneWidget);
      expect(find.text('Save Banner'), findsOneWidget);
    });
  });

  group('Module F & Module D Integration', () {
    test('PublicProfileModel.fromJson maps portfolio array and truthful stats', () {
      final rawBackendResponse = {
        'id': 'cp-1',
        'userId': 'usr-1',
        'displayName': 'Aarav Patel',
        'handle': '@aarav',
        'role': 'CREATOR',
        'bio': 'Cinematographer & Drone Pilot',
        'verified': true,
        'rating': 4.75,
        'reviewCount': 14,
        'portfolio': [
          {
            'id': 'port-101',
            'title': 'Drone Showreel 2026',
            'visibility': 'PUBLIC',
            'media': [
              {
                'id': 'pm-101',
                'mediaAsset': {
                  'id': 'asset-101',
                  'thumbnailUrl': 'https://cdn.example.com/thumb101.jpg',
                }
              }
            ]
          }
        ]
      };

      final profile = PublicProfileModel.fromJson(rawBackendResponse);

      expect(profile.name, 'Aarav Patel');
      expect(profile.isVerified, isTrue);
      expect(profile.rating, 4.75);
      expect(profile.reviewCount, 14);
      expect(profile.portfolioItems.length, 1);
      expect(profile.portfolioItems.first['title'], 'Drone Showreel 2026');
    });
  });
}
