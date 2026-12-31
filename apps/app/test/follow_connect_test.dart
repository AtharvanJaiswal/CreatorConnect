import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/follow_connect_buttons.dart';

class _FakeModuleDDataSource extends ModuleDRemoteDataSource {
  bool shouldFailFollow = false;
  bool shouldFailUnfollow = false;
  int followCalls = 0;
  int unfollowCalls = 0;

  @override
  Future<FollowActionResultModel> followUser(String targetUserId) async {
    followCalls++;
    if (shouldFailFollow) {
      throw 'Cannot follow a blocked user.';
    }
    return FollowActionResultModel(
      following: true,
      followerId: 'viewer-1',
      followingId: targetUserId,
      followersCount: 15,
      followingCount: 3,
      created: true,
    );
  }

  @override
  Future<FollowActionResultModel> unfollowUser(String targetUserId) async {
    unfollowCalls++;
    if (shouldFailUnfollow) {
      throw 'Network error while unfollowing.';
    }
    return FollowActionResultModel(
      following: false,
      followerId: 'viewer-1',
      followingId: targetUserId,
      followersCount: 14,
      followingCount: 3,
    );
  }

  @override
  Future<ConnectionRequestResult> sendConnectionRequestWithResult(
    String targetUserId, {
    String? note,
  }) async {
    return const ConnectionRequestResult(
      success: true,
      connectionId: 'conn-1',
      remainingQuota: 4,
    );
  }
}

void main() {
  setUpAll(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    SharedPreferences.setMockInitialValues({});
  });

  test('PublicProfileModel parses followersCount, followingCount, and isFollowing', () {
    final model = PublicProfileModel.fromJson({
      'id': 'profile-1',
      'userId': 'user-1',
      'name': 'Riya Sharma',
      'handle': '@riya',
      'role': 'CREATOR',
      'city': 'Delhi',
      'state': 'IN',
      'bio': 'Tech creator',
      'followersCount': 1250,
      'followingCount': 42,
      'isFollowing': true,
    });

    expect(model.userId, 'user-1');
    expect(model.followersCountValue, 1250);
    expect(model.followersCount, '1.3K');
    expect(model.followingCountValue, 42);
    expect(model.hasFollowerCount, isTrue);
    expect(model.isFollowing, isTrue);
  });

  test('FollowStateNotifier applies optimistic follow/unfollow and rolls back on error', () async {
    final fakeDs = _FakeModuleDDataSource();
    final container = ProviderContainer(
      overrides: [moduleDDataSourceProvider.overrideWithValue(fakeDs)],
    );
    addTearDown(container.dispose);

    final notifier = container.read(followStateProvider.notifier);

    // 1. Success follow reconciles with server counts
    final okFollow = await notifier.toggleFollow(
      targetUserId: 'target-user-1',
      currentFollowing: false,
      currentFollowersCount: 14,
      currentFollowingCount: 3,
    );
    expect(okFollow.ok, isTrue);
    expect(okFollow.isFollowing, isTrue);
    expect(okFollow.followersCount, 15);
    expect(fakeDs.followCalls, 1);

    final stateAfterFollow = container.read(followStateProvider)['target-user-1'];
    expect(stateAfterFollow?.isFollowing, isTrue);
    expect(stateAfterFollow?.followersCount, 15);

    // 2. Failed unfollow rolls back to previous state cleanly
    fakeDs.shouldFailUnfollow = true;
    final failUnfollow = await notifier.toggleFollow(
      targetUserId: 'target-user-1',
      currentFollowing: true,
      currentFollowersCount: 15,
      currentFollowingCount: 3,
    );
    expect(failUnfollow.ok, isFalse);
    expect(failUnfollow.errorMessage, contains('Network error'));

    final stateAfterRollback =
        container.read(followStateProvider)['target-user-1'];
    expect(stateAfterRollback?.isFollowing, isTrue);
    expect(stateAfterRollback?.followersCount, 15);
  });

  test('ConnectionQuotaNotifier prevents self-connection and records effectiveUserId on success', () async {
    final fakeDs = _FakeModuleDDataSource();
    final container = ProviderContainer(
      overrides: [moduleDDataSourceProvider.overrideWithValue(fakeDs)],
    );
    addTearDown(container.dispose);

    final quotaNotifier = container.read(connectionQuotaProvider.notifier);
    final selfRes = await quotaNotifier.requestConnectionWithResult('self');
    expect(selfRes.success, isFalse);
    expect(selfRes.errorMessage, contains('yourself'));

    final res = await quotaNotifier.requestConnectionWithResult('target-user-2');
    expect(res.success, isTrue);
    expect(
      container.read(requestedConnectionIdsProvider),
      contains('target-user-2'),
    );
  });

  testWidgets('FollowButton triggers onFollow and confirmation sheet for onUnfollow', (
    tester,
  ) async {
    var followed = false;
    var unfollowed = false;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FollowButton(
            state: FollowButtonState.follow,
            isSupported: true,
            targetName: 'Aarav',
            onFollow: () async => followed = true,
            onUnfollow: () async => unfollowed = true,
          ),
        ),
      ),
    );

    expect(find.text('Follow'), findsOneWidget);
    await tester.tap(find.text('Follow'));
    await tester.pumpAndSettle();
    expect(followed, isTrue);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FollowButton(
            state: FollowButtonState.following,
            isSupported: true,
            targetName: 'Aarav',
            onFollow: () async => followed = true,
            onUnfollow: () async => unfollowed = true,
          ),
        ),
      ),
    );

    expect(find.text('Following'), findsOneWidget);
    await tester.tap(find.text('Following'));
    await tester.pumpAndSettle();
    expect(find.text('Unfollow Aarav?'), findsOneWidget);
    await tester.tap(find.text('Unfollow'));
    await tester.pumpAndSettle();
    expect(unfollowed, isTrue);
  });
}
