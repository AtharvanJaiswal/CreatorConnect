import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:creatorconnect/core/config/feature_flags.dart';
import 'package:creatorconnect/features/reviews/data/datasources/reviews_remote_datasource.dart';
import 'package:creatorconnect/features/reviews/domain/entities/review_entities.dart';
import 'package:creatorconnect/features/reviews/presentation/controllers/reviews_controllers.dart';
import 'package:creatorconnect/features/reviews/presentation/screens/k01_write_review_screen.dart';
import 'package:creatorconnect/features/reviews/presentation/screens/k02_my_reviews_screen.dart';
import 'package:creatorconnect/features/reviews/presentation/screens/k03_review_detail_screen.dart';
import 'package:creatorconnect/features/reviews/presentation/widgets/public_reviews_section.dart';

class _FakeReviewsRepository implements ReviewsRepository {
  List<PendingReviewEntity> pending;
  List<PeerReviewEntity> received;
  List<PeerReviewEntity> given;
  ReputationSummaryEntity reputation;
  PublicReviewsPageEntity publicPage;
  ReviewsApiException? nextError;
  ReviewsApiException? reportError;
  bool throwGenericOnLoad = false;

  int submitCalls = 0;
  int updateCalls = 0;
  int reportCalls = 0;
  String? lastSubmittedFeedback;
  int? lastSubmittedRating;
  String? lastUpdatedFeedback;
  ReviewReportReason? lastReportReason;
  String? lastReportDetails;
  String? lastAlsoBlockUserId;

  _FakeReviewsRepository({
    this.pending = const [],
    this.received = const [],
    this.given = const [],
    ReputationSummaryEntity? reputation,
    PublicReviewsPageEntity? publicPage,
  })  : reputation = reputation ??
            const ReputationSummaryEntity(
              userId: 'u_me',
              totalReviews: 0,
              completedProjectCount: 1,
            ),
        publicPage = publicPage ?? const PublicReviewsPageEntity(items: []);

  @override
  Future<List<PendingReviewEntity>> getPendingReviews() async {
    if (nextError != null) throw nextError!;
    return pending;
  }

  @override
  Future<PeerReviewEntity> getReview(String reviewId) async {
    if (nextError != null) throw nextError!;
    for (final r in [...received, ...given, ...publicPage.items]) {
      if (r.id == reviewId) return r;
    }
    throw const ReviewsApiException(
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Review not found',
    );
  }

  @override
  Future<ReputationSummaryEntity> getUserReputation(String userId) async {
    if (nextError != null) throw nextError!;
    return reputation;
  }

  @override
  Future<PublicReviewsPageEntity> getUserReviews(
    String userId, {
    String? cursor,
    int limit = 20,
    int? minRating,
  }) async {
    if (nextError != null) throw nextError!;
    return publicPage;
  }

  @override
  Future<MyReviewsBundle> loadMyReviewsBundle(String currentUserId) async {
    if (nextError != null) throw nextError!;
    if (throwGenericOnLoad) throw Exception('Unexpected failure');
    return MyReviewsBundle(
      reputation: reputation,
      pending: pending,
      received: received,
      given: given,
    );
  }

  @override
  Future<void> reportReview(
    String reviewId, {
    required ReviewReportReason reason,
    required String details,
    String? alsoBlockUserId,
  }) async {
    if (reportError != null) throw reportError!;
    reportCalls++;
    lastReportReason = reason;
    lastReportDetails = details;
    lastAlsoBlockUserId = alsoBlockUserId;
  }

  @override
  Future<PeerReviewEntity> submitReview(
    String projectId, {
    required int rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    required String feedback,
  }) async {
    if (nextError != null) throw nextError!;
    submitCalls++;
    lastSubmittedRating = rating;
    lastSubmittedFeedback = feedback;
    final created = PeerReviewEntity(
      id: 'rev_created_$submitCalls',
      projectId: projectId,
      projectTitle: 'Diwali Reel Campaign',
      reviewerId: 'u_me',
      revieweeId: 'u_brand',
      rating: rating,
      communicationRating: communicationRating,
      qualityRating: qualityRating,
      adherenceRating: adherenceRating,
      feedback: feedback,
      status: ReviewStatus.published,
      editCount: 0,
      createdAt: DateTime.now().toUtc(),
      updatedAt: DateTime.now().toUtc(),
      revieweeName: 'Aurora Labs',
    );
    given = [created, ...given];
    pending = pending.where((p) => p.projectId != projectId).toList();
    return created;
  }

  @override
  Future<PeerReviewEntity> updateReview(
    String reviewId, {
    int? rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    String? feedback,
  }) async {
    if (nextError != null) throw nextError!;
    updateCalls++;
    lastUpdatedFeedback = feedback;
    final existing = given.firstWhere((r) => r.id == reviewId);
    final updated = existing.copyWith(
      rating: rating ?? existing.rating,
      communicationRating: communicationRating,
      qualityRating: qualityRating,
      adherenceRating: adherenceRating,
      feedback: feedback ?? existing.feedback,
      editCount: existing.editCount + 1,
      editedAt: DateTime.now().toUtc(),
      updatedAt: DateTime.now().toUtc(),
    );
    given = given.map((r) => r.id == reviewId ? updated : r).toList();
    return updated;
  }
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  tearDown(() {
    FeatureFlags.enableAllDefaults();
  });

  group('Module K Domain & Validation', () {
    test('PeerReviewEntity parses reviewer firstName/lastName/avatarUrl', () {
      final entity = PeerReviewEntity.fromJson({
        'id': 'rev_1',
        'projectId': 'proj_1',
        'reviewerId': 'u_1',
        'revieweeId': 'u_2',
        'rating': 5,
        'feedback': 'Very smooth delivery and clear creative briefs throughout.',
        'status': 'PUBLISHED',
        'editCount': 0,
        'createdAt': '2026-06-01T10:00:00.000Z',
        'updatedAt': '2026-06-01T10:00:00.000Z',
        'reviewer': {
          'id': 'u_1',
          'firstName': 'Aarav',
          'lastName': 'Mehta',
          'avatarUrl': 'https://cdn.example.com/aarav.jpg',
        },
        'project': {'title': 'Summer Drop Reels'},
      });

      expect(entity.reviewerName, 'Aarav Mehta');
      expect(entity.reviewerAvatarUrl, 'https://cdn.example.com/aarav.jpg');
      expect(entity.projectTitle, 'Summer Drop Reels');
    });

    test('PeerReviewEntity enforces exact 48-hour author edit window and moderation lock', () {
      final createdAt = DateTime.utc(2026, 6, 1, 12, 0);
      final review = PeerReviewEntity(
        id: 'rev_edit',
        projectId: 'proj_1',
        reviewerId: 'u_author',
        revieweeId: 'u_target',
        rating: 4,
        feedback: 'Solid execution and communicative partner.',
        status: ReviewStatus.published,
        editCount: 0,
        createdAt: createdAt,
        updatedAt: createdAt,
      );

      expect(
        review.isEditableBy('u_author', now: createdAt.add(const Duration(hours: 47))),
        isTrue,
      );
      expect(
        review.remainingEditLabel(now: createdAt.add(const Duration(hours: 47))),
        'Editable for 1h left',
      );
      expect(
        review.isEditableBy('u_author', now: createdAt.add(const Duration(hours: 48, minutes: 1))),
        isFalse,
      );
      expect(
        review.remainingEditLabel(now: createdAt.add(const Duration(hours: 48, minutes: 1))),
        'Edit window closed',
      );
      expect(
        review.isEditableBy('u_other', now: createdAt.add(const Duration(hours: 1))),
        isFalse,
      );

      final hidden = review.copyWith(status: ReviewStatus.hidden);
      expect(
        hidden.isEditableBy('u_author', now: createdAt.add(const Duration(hours: 1))),
        isFalse,
      );
      expect(
        hidden.remainingEditLabel(now: createdAt.add(const Duration(hours: 1))),
        'Edit locked',
      );
    });

    test('ReputationSummaryEntity handles cold-start 0 reviews vs populated scores', () {
      final empty = ReputationSummaryEntity.fromJson({
        'userId': 'u_1',
        'totalReviews': 0,
        'averageRating': null,
        'bayesianScore': null,
        'completedProjectCount': 2,
      });
      expect(empty.hasReviews, isFalse);
      expect(empty.averageRating, isNull);

      final populated = ReputationSummaryEntity.fromJson({
        'userId': 'u_1',
        'totalReviews': 2,
        'averageRating': 4.5,
        'bayesianScore': 4.14,
        'ratingDistribution': {'5': 1, '4': 1, '3': 0, '2': 0, '1': 0},
        'completedProjectCount': 2,
      });
      expect(populated.hasReviews, isTrue);
      expect(populated.averageRating, 4.5);
      expect(populated.bayesianScore, 4.14);
      expect(populated.ratingDistribution[5], 1);
    });

    test('ReviewValidation matches backend DTO bounds (rating 1..5, feedback 1..2000, report 1..1000)', () {
      expect(ReviewValidation.validateRating(null), isNotNull);
      expect(ReviewValidation.validateRating(0), isNotNull);
      expect(ReviewValidation.validateRating(5), isNull);

      expect(ReviewValidation.validateFeedback('   '), isNotNull);
      expect(ReviewValidation.validateFeedback('short'), isNull);
      expect(ReviewValidation.validateFeedback('x' * 2001), isNotNull);
      expect(ReviewValidation.validateFeedback('Great creative direction and prompt approval.'), isNull);

      expect(ReviewValidation.validateReportDetails('  '), isNotNull);
      expect(ReviewValidation.validateReportDetails('spam'), isNull);
      expect(ReviewValidation.validateReportDetails('x' * 1001), isNotNull);
      expect(ReviewValidation.validateReportDetails('Contains external spam phone numbers.'), isNull);
    });
  });

  group('K01 Write & Edit Review Screen', () {
    testWidgets('validates rating + feedback, submits review, and opens DLG-76 sheet', (tester) async {
      final fakeRepo = _FakeReviewsRepository();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: K01WriteReviewScreen(
              projectId: 'proj_101',
              projectTitle: 'Diwali Reel Campaign',
              counterpartyName: 'Aurora Labs',
              counterpartyRole: 'BRAND',
            ),
          ),
        ),
      );

      // Submit empty -> validation message shown, no network call
      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();
      expect(find.text('Please select a rating from 1 to 5 stars.'), findsOneWidget);
      expect(find.text('Please share written feedback about the collaboration.'), findsOneWidget);
      expect(fakeRepo.submitCalls, 0);

      // Tap 5th star
      await tester.tap(find.byIcon(Icons.star_border_rounded).last);
      await tester.pump();

      // Enter valid feedback
      await tester.enterText(
        find.byType(TextField),
        'Clear brief, fast feedback, and timely milestone approval.',
      );
      await tester.pump();

      await tester.tap(find.text('Submit review'));
      await tester.pumpAndSettle();

      expect(fakeRepo.submitCalls, 1);
      expect(fakeRepo.lastSubmittedRating, 5);
      expect(find.text('Review sent'), findsOneWidget);
      expect(find.text('Done'), findsOneWidget);
    });

    testWidgets('reuses K01 form in Edit Mode inside 48h window and locks after 48h', (tester) async {
      final recent = PeerReviewEntity(
        id: 'rev_edit_1',
        projectId: 'proj_202',
        projectTitle: 'Studio Lookbook',
        reviewerId: 'u_me',
        revieweeId: 'u_brand',
        rating: 4,
        feedback: 'Initial solid collaboration feedback.',
        status: ReviewStatus.published,
        editCount: 0,
        createdAt: DateTime.now().toUtc().subtract(const Duration(hours: 3)),
        updatedAt: DateTime.now().toUtc().subtract(const Duration(hours: 3)),
      );
      final fakeRepo = _FakeReviewsRepository(given: [recent]);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: MaterialApp(
            home: K01WriteReviewScreen(
              projectId: recent.projectId,
              projectTitle: recent.projectTitle!,
              counterpartyName: 'Studio Frame',
              existingReview: recent,
            ),
          ),
        ),
      );

      expect(find.text('Edit review'), findsOneWidget);
      expect(find.text('Save changes'), findsOneWidget);
      expect(find.text('Initial solid collaboration feedback.'), findsOneWidget);

      await tester.enterText(
        find.byType(TextField),
        'Updated feedback after final deliverable wrap-up.',
      );
      await tester.tap(find.text('Save changes'));
      await tester.pumpAndSettle();

      expect(fakeRepo.updateCalls, 1);
      expect(fakeRepo.lastUpdatedFeedback, 'Updated feedback after final deliverable wrap-up.');
      expect(find.text('Review updated'), findsOneWidget);

      // Expired 48h window locks submission
      final expired = recent.copyWith();
      final expiredReview = PeerReviewEntity(
        id: expired.id,
        projectId: expired.projectId,
        projectTitle: expired.projectTitle,
        reviewerId: expired.reviewerId,
        revieweeId: expired.revieweeId,
        rating: expired.rating,
        feedback: expired.feedback,
        status: ReviewStatus.published,
        editCount: 0,
        createdAt: DateTime.now().toUtc().subtract(const Duration(hours: 50)),
        updatedAt: DateTime.now().toUtc().subtract(const Duration(hours: 50)),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: MaterialApp(
            home: K01WriteReviewScreen(
              projectId: expiredReview.projectId,
              projectTitle: 'Studio Lookbook',
              counterpartyName: 'Studio Frame',
              existingReview: expiredReview,
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Edit window closed'), findsWidgets);
    });
  });

  group('K02 My Reviews & K03 Detail + DLG-95 Report', () {
    testWidgets('renders Pending, Received, and Given tabs with 48h Edit gating', (tester) async {
      final now = DateTime.now().toUtc();
      final fakeRepo = _FakeReviewsRepository(
        reputation: const ReputationSummaryEntity(
          userId: 'u_me',
          totalReviews: 1,
          averageRating: 5.0,
          bayesianScore: 4.17,
          completedProjectCount: 2,
        ),
        pending: [
          PendingReviewEntity(
            projectId: 'proj_pending',
            projectTitle: 'Monsoon Campaign',
            completedAt: now.subtract(const Duration(days: 1)),
            counterpartyId: 'u_brand_1',
            counterpartyName: 'Velvet Studio',
            counterpartyRole: 'BRAND',
          ),
        ],
        received: [
          PeerReviewEntity(
            id: 'rev_recv_1',
            projectId: 'proj_done_1',
            projectTitle: 'Summer Reels',
            reviewerId: 'u_brand_2',
            revieweeId: 'u_me',
            rating: 5,
            feedback: 'Delivered sharp edits ahead of schedule.',
            status: ReviewStatus.published,
            editCount: 0,
            createdAt: now.subtract(const Duration(days: 2)),
            updatedAt: now.subtract(const Duration(days: 2)),
            reviewerName: 'Kiran Brand',
          ),
        ],
        given: [
          PeerReviewEntity(
            id: 'rev_given_editable',
            projectId: 'proj_done_2',
            projectTitle: 'Lookbook Shoot',
            reviewerId: 'u_me',
            revieweeId: 'u_brand_3',
            rating: 4,
            feedback: 'Great coordination on set throughout shoot day.',
            status: ReviewStatus.published,
            editCount: 0,
            createdAt: now.subtract(const Duration(hours: 6)),
            updatedAt: now.subtract(const Duration(hours: 6)),
            revieweeName: 'Nova Fashion',
          ),
          PeerReviewEntity(
            id: 'rev_given_expired',
            projectId: 'proj_done_3',
            projectTitle: 'Podcast Episode',
            reviewerId: 'u_me',
            revieweeId: 'u_brand_4',
            rating: 5,
            feedback: 'Awesome production audio workflow from start to finish.',
            status: ReviewStatus.published,
            editCount: 0,
            createdAt: now.subtract(const Duration(hours: 72)),
            updatedAt: now.subtract(const Duration(hours: 72)),
            revieweeName: 'Echo Media',
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
            myReviewsControllerProvider.overrideWith(
              (ref) => MyReviewsNotifier(
                fakeRepo,
                userIdResolver: () async => 'u_me',
              ),
            ),
          ],
          child: const MaterialApp(
            home: K02MyReviewsScreen(initialTab: MyReviewsTab.pending),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Pending tab
      expect(find.text('Velvet Studio'), findsOneWidget);
      expect(find.text('Write review →'), findsOneWidget);

      // Switch to Received tab
      await tester.tap(find.text('Received (1)'));
      await tester.pumpAndSettle();
      expect(find.text('Kiran Brand'), findsOneWidget);

      // Switch to Given tab: one editable, one expired
      await tester.tap(find.text('Given (2)'));
      await tester.pumpAndSettle();
      expect(find.text('Nova Fashion'), findsOneWidget);
      expect(find.text('Edit review'), findsOneWidget);
      expect(find.text('Echo Media'), findsOneWidget);
      expect(find.text('Edit window closed'), findsWidgets);
    });

    testWidgets('shows Empty state and Error + Retry state cleanly', (tester) async {
      final fakeRepo = _FakeReviewsRepository();
      fakeRepo.nextError = const ReviewsApiException(
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: "We couldn't connect right now. Check your network and try again.",
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
            myReviewsControllerProvider.overrideWith(
              (ref) => MyReviewsNotifier(
                fakeRepo,
                userIdResolver: () async => 'u_me',
              ),
            ),
          ],
          child: const MaterialApp(
            home: K02MyReviewsScreen(initialTab: MyReviewsTab.pending),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Retry'), findsOneWidget);

      // Recover on Retry -> Empty Pending state
      fakeRepo.nextError = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(find.text('No pending reviews'), findsOneWidget);
      expect(find.text('Browse assignments →'), findsOneWidget);
    });

    testWidgets('K03 opens DLG-95 Report sheet and submits report + optional block', (tester) async {
      final now = DateTime.now().toUtc();
      final review = PeerReviewEntity(
        id: 'rev_public_1',
        projectId: 'proj_1',
        projectTitle: 'Brand Collaboration',
        reviewerId: 'u_other_person',
        revieweeId: 'u_me',
        rating: 2,
        feedback: 'Suspicious off-platform solicitation link in review text.',
        status: ReviewStatus.published,
        editCount: 0,
        createdAt: now.subtract(const Duration(days: 3)),
        updatedAt: now.subtract(const Duration(days: 3)),
        reviewerName: 'Other User',
      );
      final fakeRepo = _FakeReviewsRepository(received: [review]);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
            myReviewsControllerProvider.overrideWith(
              (ref) => MyReviewsNotifier(
                fakeRepo,
                userIdResolver: () async => 'u_me',
              ),
            ),
          ],
          child: MaterialApp(
            home: K03ReviewDetailScreen(
              reviewId: review.id,
              initialReview: review,
              currentUserId: 'u_me',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Report'), findsOneWidget);
      await tester.tap(find.text('Report'));
      await tester.pumpAndSettle();

      expect(find.text('Report this review'), findsOneWidget);
      await tester.tap(find.text(ReviewReportReason.spam.label));
      await tester.pump();
      await tester.ensureVisible(find.byType(TextField));
      await tester.enterText(
        find.byType(TextField),
        'Soliciting off-platform payments inside public review text.',
      );
      await tester.pump();

      final submitFinder = find.text('Submit');
      await tester.ensureVisible(submitFinder);
      await tester.pumpAndSettle();
      await tester.tap(submitFinder);
      await tester.pumpAndSettle();

      expect(fakeRepo.reportCalls, 1);
      expect(fakeRepo.lastReportReason, ReviewReportReason.spam);
      expect(
        fakeRepo.lastReportDetails,
        'Soliciting off-platform payments inside public review text.',
      );
    });
  });

  group('PublicReviewsSection & Feature Flag Gating', () {
    testWidgets('hides PublicReviewsSection completely when FeatureFlags.enablePeerReviews is false', (tester) async {
      final fakeRepo = _FakeReviewsRepository(
        reputation: const ReputationSummaryEntity(
          userId: 'u_target',
          totalReviews: 1,
          averageRating: 4.8,
          bayesianScore: 4.13,
          completedProjectCount: 1,
        ),
      );

      FeatureFlags.enablePeerReviews = false;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            reviewsRepositoryProvider.overrideWithValue(fakeRepo),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: PublicReviewsSection(
                targetUserId: 'u_target',
                emptyLabel: 'No creator reviews yet',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('4.8'), findsNothing);
      expect(find.text('No creator reviews yet'), findsNothing);
    });
  });
}
