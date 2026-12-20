import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/domain/entities/profile_entities.dart';
import 'package:creatorconnect/features/profile/presentation/bottom_sheets/quick_edit_profile_sheet.dart';
import 'package:creatorconnect/features/profile/presentation/widgets/studio_components.dart';
import 'package:creatorconnect/features/settings/presentation/screens/legal_policies_screen.dart';

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('DarkStudioHeroCard and StudioSegmentedTabs render and switch', (
    tester,
  ) async {
    int currentTab = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => Column(
              children: [
                const DarkStudioHeroCard(
                  child: Text(
                    'Hero Content',
                    style: TextStyle(color: Colors.white),
                  ),
                ),
                StudioSegmentedTabs(
                  labels: const ['Overview', 'Portfolio', 'Socials', 'Account'],
                  selectedIndex: currentTab,
                  onChanged: (idx) => setState(() => currentTab = idx),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    expect(find.text('Hero Content'), findsOneWidget);
    await tester.tap(find.text('Socials'));
    await tester.pumpAndSettle();
    expect(currentTab, 2);
  });

  testWidgets('ME-02 QuickEditProfileSheet displays live counters and email', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: QuickEditProfileSheet(
            initialBasicInfo: const BasicInfoData(
              displayName: 'Aarav',
              bio: 'Tech creator',
              city: 'Mumbai',
              hubName: 'Andheri West',
            ),
            email: 'aarav@example.com',
            repository: ProfileRepositoryImpl.instance,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Quick Edit Profile'), findsOneWidget);
    expect(find.text('5/50'), findsOneWidget);
    expect(find.text('12/500'), findsOneWidget);
    expect(find.text('Mumbai · Andheri West'), findsOneWidget);
    expect(find.textContaining('aarav@example.com'), findsOneWidget);
    expect(find.text('Save Changes'), findsOneWidget);
  });

  testWidgets('N10 LegalPoliciesScreen renders monochrome icons without fake date', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: LegalPoliciesScreen()));
    await tester.pumpAndSettle();

    expect(find.text('Legal & Policies', findRichText: true), findsOneWidget);
    expect(find.text('Terms of Service'), findsOneWidget);
    expect(find.text('Last updated: 1 Nov 2026'), findsNothing);
    expect(find.byType(StudioIconWell), findsNWidgets(4));
  });
}
