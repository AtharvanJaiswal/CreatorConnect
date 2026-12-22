import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:creatorconnect/core/config/feature_flags.dart';
import 'package:creatorconnect/features/auth/data/datasources/auth_local_datasource.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/community/presentation/screens/j01_community_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d01_creator_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d02_brand_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d03_empty_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/module_d_shell_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/offline_banner_widget.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_remote_datasource.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/domain/entities/profile_entities.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _MockDashboardRemoteDataSource extends ModuleDRemoteDataSource {
  final Map<String, dynamic>? responseOverride;
  final bool shouldThrow;
  String? lastRequestedRole;

  _MockDashboardRemoteDataSource({
    this.responseOverride,
    this.shouldThrow = false,
  });

  @override
  Future<Map<String, dynamic>> getHomeDashboard({
    String? role,
    String? userId,
  }) async {
    lastRequestedRole = role;
    if (shouldThrow) {
      throw Exception('Connection timed out');
    }
    return responseOverride ??
        {
          'role': 'CREATOR',
          'completionPercentage': 90,
          'greeting': 'Good morning 👋',
          'stats': {'profileViews': 124, 'rating': 4.9, 'openBriefsCount': 2},
          'recommendedProfiles': [
            {
              'id': 'rec-1',
              'name': 'Urban Vogue',
              'handle': '@urbanvogue',
              'role': 'BRAND',
              'niche': 'Fashion & Lifestyle',
              'city': 'Bengaluru',
              'avatarUrl': '',
            },
            {
              'id': 'rec-2',
              'name': 'PixelForge',
              'handle': '@pixelforge',
              'role': 'BRAND',
              'niche': 'Tech',
              'city': 'Bengaluru',
              'avatarUrl': '',
            },
          ],
          'nearbyOpportunities': [
            {
              'id': 'opp-fashion',
              'title': 'Summer Lookbook Reels Shoot',
              'brandName': 'Urban Vogue',
              'category': 'Fashion & Lifestyle',
              'budget': 22000,
              'location': 'Bengaluru',
              'deadline': '2 days left',
              'deliverableType': '2 Reels',
            },
            {
              'id': 'opp-tech',
              'title': 'AI Laptop Unboxing Series',
              'brandName': 'PixelForge',
              'category': 'Tech',
              'budget': 30000,
              'location': 'Bengaluru',
              'deadline': '4 days left',
              'deliverableType': '1 YouTube Video',
            },
          ],
        };
  }
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    ProfileRepositoryImpl.resetForTesting();
  });

  group('Dashboard Category & Persona Tests', () {
    test(
      'HomeDashboardNotifier preserves PROFESSIONAL and PODCASTER roles when backend falls back to CREATOR',
      () async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveSelectedRole('PROFESSIONAL');

        final profileRepo = ProfileRepositoryImpl.instance;
        await profileRepo.saveBasicInfoDraft(
          const BasicInfoData(displayName: 'Arjun', city: 'Bengaluru'),
        );
        await profileRepo.saveCategorySelection(const [
          '018f0001-0000-7000-8000-000000000004', // Tech
        ]);
        await profileRepo.saveProfessionalDetailsDraft(
          const ProfessionalDetailsData(
            professionalType: 'Cinematographer',
            experience: '3–5 years',
          ),
        );

        final mockDs = _MockDashboardRemoteDataSource(
          responseOverride: {
            'role':
                'CREATOR', // Backend currently returns 'CREATOR' for non-BRAND roles
            'completionPercentage': 80,
            'greeting': 'Good morning, Arjun 👋',
            'stats': {'profileViews': 40, 'rating': 4.8, 'openBriefsCount': 2},
            'recommendedProfiles': [],
            'nearbyOpportunities': [],
          },
        );

        final notifier = HomeDashboardNotifier(mockDs, authLocal, profileRepo);
        await notifier.loadDashboard('PROFESSIONAL');

        expect(notifier.state.role, 'PROFESSIONAL');
        expect(await authLocal.getSelectedRole(), 'PROFESSIONAL');
        expect(notifier.state.city, 'Bengaluru');
        expect(notifier.state.roleSpecialty, 'Cinematographer');
        expect(notifier.state.selectedCategories, contains('Tech'));

        await notifier.loadDashboard('PODCASTER');
        expect(notifier.state.role, 'PODCASTER');
        expect(await authLocal.getSelectedRole(), 'PODCASTER');
      },
    );

    test(
      'HomeDashboardNotifier offline fallback preserves empty real state without faking items',
      () async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveSelectedRole('PODCASTER');

        final profileRepo = ProfileRepositoryImpl.instance;
        await profileRepo.saveBasicInfoDraft(
          const BasicInfoData(displayName: 'Meera', city: 'Delhi NCR'),
        );
        await profileRepo.savePodcastDetailsDraft(
          const PodcastDetailsData(
            showName: 'Founder Frequency',
            category: 'Tech',
          ),
        );

        final offlineDs = _MockDashboardRemoteDataSource(shouldThrow: true);
        final notifier = HomeDashboardNotifier(
          offlineDs,
          authLocal,
          profileRepo,
        );
        await notifier.loadDashboard('PODCASTER');

        expect(notifier.state.isOfflineFallback, isTrue);
        expect(notifier.state.role, 'PODCASTER');
        expect(notifier.state.city, 'Delhi NCR');
        expect(notifier.state.roleSpecialty, 'Founder Frequency');
        expect(notifier.state.recommendedProfiles, isEmpty);
        expect(notifier.state.nearbyOpportunities, isEmpty);

        // Online fetch followed by category filtering narrows and resets cleanly
        final onlineDs = _MockDashboardRemoteDataSource();
        final onlineNotifier = HomeDashboardNotifier(
          onlineDs,
          authLocal,
          profileRepo,
        );
        await onlineNotifier.loadDashboard('CREATOR');
        expect(onlineNotifier.state.nearbyOpportunities.length, 2);

        onlineNotifier.selectCategoryFilter('Tech');
        expect(onlineNotifier.state.activeCategoryFilter, 'Tech');
        expect(onlineNotifier.state.filteredOpportunities.length, 1);
        expect(
          onlineNotifier.state.filteredOpportunities.first.title,
          'AI Laptop Unboxing Series',
        );

        onlineNotifier.selectCategoryFilter(null);
        expect(onlineNotifier.state.activeCategoryFilter, isNull);
        expect(onlineNotifier.state.filteredOpportunities.length, 2);
      },
    );

    testWidgets(
      'D01CreatorHomeScreen adapts UI for CREATOR and preserves 2-card Bento KPIs',
      (tester) async {
        final profileRepo = ProfileRepositoryImpl.instance;
        await profileRepo.saveBasicInfoDraft(
          const BasicInfoData(displayName: 'Priya', city: 'Bengaluru'),
        );
        await profileRepo.saveCategorySelection(const [
          '018f0001-0000-7000-8000-000000000001', // Fashion & Lifestyle
          '018f0001-0000-7000-8000-000000000004', // Tech
        ]);

        final mockDs = _MockDashboardRemoteDataSource();

        await tester.pumpWidget(
          ProviderScope(
            overrides: [moduleDDataSourceProvider.overrideWithValue(mockDs)],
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

        // Core header & 2-card Bento KPI labels preserved (Views card removed)
        expect(find.text('Priya'), findsOneWidget);
        expect(find.text('EARNED'), findsOneWidget);
        expect(find.text('RATING'), findsOneWidget);
        expect(find.text('Views'), findsNothing);
        expect(find.text('Rate Card'), findsOneWidget);
        expect(find.text('Portfolio'), findsOneWidget);
        expect(find.text('Payouts'), findsOneWidget);
        expect(find.text('Post Collaboration'), findsOneWidget);
        expect(find.text('ACTIVE DELIVERABLE'), findsOneWidget);
        expect(find.textContaining('Bengaluru'), findsAtLeastNWidgets(1));
        await tester.scrollUntilVisible(
          find.text('LATEST BRIEFS'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('LATEST BRIEFS'), findsOneWidget);
      },
    );

    testWidgets(
      'D01CreatorHomeScreen adapts headings for PRODUCTION PRO and PODCASTER categories',
      (tester) async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveSelectedRole('PROFESSIONAL');

        final profileRepo = ProfileRepositoryImpl.instance;
        await profileRepo.saveBasicInfoDraft(
          const BasicInfoData(displayName: 'Rohan', city: 'Pune'),
        );
        await profileRepo.saveProfessionalDetailsDraft(
          const ProfessionalDetailsData(professionalType: 'Video editor'),
        );

        final mockDs = _MockDashboardRemoteDataSource(shouldThrow: true);

        await tester.pumpWidget(
          ProviderScope(
            overrides: [moduleDDataSourceProvider.overrideWithValue(mockDs)],
            child: MaterialApp(
              home: Consumer(
                builder: (context, ref, _) {
                  return D01CreatorHomeScreen(
                    onNavigateToNotifications: () {},
                    onNavigateToChat: () {},
                    onOpenProfile: (_) {},
                    onApplyOpportunity: (_) {},
                  );
                },
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(OfflineBannerWidget), findsOneWidget);
        expect(find.text('PRODUCTION PRO'), findsOneWidget);
        expect(find.text('Rate Card'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('Creators & Studios Hiring'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('Creators & Studios Hiring'), findsOneWidget);

        // Verify PODCASTER persona copy via switchRole
        final element = tester.element(find.byType(D01CreatorHomeScreen));
        final container = ProviderScope.containerOf(element);
        container.read(homeDashboardProvider.notifier).switchRole('PODCASTER');
        await tester.pumpAndSettle();

        await tester.drag(find.byType(CustomScrollView), const Offset(0, 800));
        await tester.pumpAndSettle();
        expect(find.text('PODCASTER'), findsOneWidget);
        expect(find.text('Show Details'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('Guest & Audio Matches'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        expect(find.text('Guest & Audio Matches'), findsOneWidget);
      },
    );

    testWidgets(
      'D02BrandHomeScreen renders real backend metrics, brief categories, and applicant callback',
      (tester) async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveSelectedRole('BRAND');

        final profileRepo = ProfileRepositoryImpl.instance;
        await profileRepo.saveCompanyDetailsDraft(
          const CompanyDetailsData(
            companyName: 'Verve Skincare',
            businessCategory: 'Fashion & Lifestyle',
            city: 'Mumbai MMR',
          ),
        );

        final mockDs = _MockDashboardRemoteDataSource(
          responseOverride: {
            'role': 'BRAND',
            'completionPercentage': 100,
            'greeting': 'Welcome back, Verve Skincare 👋',
            'stats': {
              'totalApplicants': 42,
              'activeBriefs': 3,
              'hiredCount': 7,
            },
            'campaignPipeline': [
              {
                'id': 'b-101',
                'title': 'Festive Glow Reels',
                'category': 'Fashion & Lifestyle',
                'appliedCount': 15,
                'maxApplicants': 30,
                'daysLeft': 5,
              },
            ],
            'activeCampaigns': [
              {
                'id': 'b-101',
                'title': 'Festive Glow Reels',
                'category': 'Fashion & Lifestyle',
                'appliedCount': 15,
                'maxApplicants': 30,
                'daysLeft': 5,
              },
            ],
            'featuredCreators': [
              {
                'id': 'cr-9',
                'name': 'Kavya Nair',
                'handle': '@kavyanair',
                'role': 'CREATOR',
                'niche': 'Fashion & Lifestyle',
                'city': 'Mumbai',
                'avatarUrl': '',
              },
            ],
          },
        );

        String? managedBriefId;

        await tester.pumpWidget(
          ProviderScope(
            overrides: [moduleDDataSourceProvider.overrideWithValue(mockDs)],
            child: MaterialApp(
              home: D02BrandHomeScreen(
                onNavigateToNotifications: () {},
                onNavigateToChat: () {},
                onOpenProfile: (_) {},
                onManageApplicants: (id) => managedBriefId = id,
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.textContaining('Brand Workspace'), findsOneWidget);
        expect(find.text('+ Post Paid Brief'), findsOneWidget);
        expect(find.text('42'), findsOneWidget);
        expect(find.text('APPLICANTS'), findsOneWidget);
        expect(find.text('3'), findsOneWidget);
        expect(find.text('ACTIVE BRIEFS'), findsOneWidget);
        expect(find.text('7'), findsOneWidget);
        expect(find.text('HIRED SO FAR'), findsOneWidget);

        await tester.drag(find.byType(CustomScrollView), const Offset(0, -450));
        await tester.pumpAndSettle();
        expect(find.text('Festive Glow Reels'), findsOneWidget);

        await tester.tap(find.text('Manage Applicants →'));
        expect(managedBriefId, 'b-101');
      },
    );

    testWidgets(
      'D03EmptyHomeScreen renders dynamic completion percentage and selected category chips',
      (tester) async {
        var pickCatCalled = false;

        await tester.pumpWidget(
          MaterialApp(
            home: D03EmptyHomeScreen(
              completionPercentage: 65,
              roleKey: 'CREATOR',
              selectedCategories: const ['Tech', 'Gaming & Esports'],
              onContinueProfileSetup: () {},
              onExploreDiscovery: () {},
              onPickCategories: () => pickCatCalled = true,
            ),
          ),
        );

        expect(find.text('65%'), findsOneWidget);
        expect(find.text('Your profile is 65% complete'), findsOneWidget);
        expect(find.text('Tech'), findsOneWidget);
        expect(find.text('Gaming & Esports'), findsOneWidget);

        await tester.ensureVisible(find.text('Set Preferences'));
        await tester.tap(find.text('Set Preferences'));
        expect(pickCatCalled, isTrue);
      },
    );

    testWidgets(
      'ModuleDShellScreen routes complete BRAND role to D02BrandHomeScreen and switches center tab to Community',
      (tester) async {
        FeatureFlags.resetToPhase1Defaults();
        final authLocal = AuthLocalDataSource();
        await authLocal.saveSelectedRole('BRAND');

        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_brand_shell',
                'roles': ['BRAND'],
                'fullName': 'Acme Apparel',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'u_brand_shell',
                  'fullName': 'Acme Apparel',
                  'roles': ['BRAND'],
                },
                'brand': {
                  'companyName': 'Acme Apparel',
                  'bio':
                      'Direct-to-consumer streetwear brand creating campaigns.',
                  'industry': 'D2C & Retail',
                  'companySize': '11-50',
                  'websiteUrl': 'https://acmeapparel.in',
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });
        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);
        await profileRepo.reloadFromBackend();

        final mockDs = _MockDashboardRemoteDataSource(
          responseOverride: {
            'role': 'BRAND',
            'completionPercentage': 90,
            'greeting': 'Welcome 👋',
            'stats': {'profileViews': 10, 'rating': 4.9, 'openBriefsCount': 2},
            'recommendedProfiles': [],
            'nearbyOpportunities': [],
          },
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [moduleDDataSourceProvider.overrideWithValue(mockDs)],
            child: const MaterialApp(home: ModuleDShellScreen()),
          ),
        );
        await tester.pumpAndSettle();

        // Authoritative BRAND role with completed server profile routes to D02BrandHomeScreen
        expect(find.byType(D02BrandHomeScreen), findsOneWidget);
        expect(find.byType(D01CreatorHomeScreen), findsNothing);

        // Shared bottom navigation preserves Community access on the center CTA
        expect(find.byIcon(Icons.groups_outlined), findsOneWidget);
        await tester.tap(find.bySemanticsLabel('Community'));
        await tester.pumpAndSettle();

        expect(find.byType(J01CommunityHomeScreen), findsOneWidget);
        expect(find.text('New Post'), findsOneWidget);
      },
    );
  });
}
