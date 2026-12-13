import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../data/repositories/profile_repository_impl.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/repositories/profile_repository.dart';

@immutable
class ProfileOverviewState {
  final UserRole activeRole;
  final ProfileOverviewData? overview;
  final bool isLoading;
  final String? errorMessage;

  const ProfileOverviewState({
    this.activeRole = UserRole.creator,
    this.overview,
    this.isLoading = true,
    this.errorMessage,
  });

  int get completionPercentage => overview?.completionPercentage ?? 0;
  bool get isScoreAvailable => overview?.isScoreAvailable ?? false;
  bool get isComplete => overview?.isLevel1 ?? false;
  bool get fetchFailed => (overview?.fetchFailed ?? false) || errorMessage != null;
  CompletionScoreSource get scoreSource =>
      overview?.scoreSource ?? CompletionScoreSource.unavailable;
  Set<String> get unsyncedSections => overview?.unsyncedSections ?? const {};

  ProfileOverviewState copyWith({
    UserRole? activeRole,
    ProfileOverviewData? overview,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ProfileOverviewState(
      activeRole: activeRole ?? this.activeRole,
      overview: overview ?? this.overview,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Single shared Riverpod controller for profile completion & role status across
/// C01, UserProfileScreen, and all role dashboards.
class ProfileOverviewNotifier extends StateNotifier<ProfileOverviewState> {
  final ProfileRepository _repository;
  late final VoidCallback _revisionListener;
  bool _loadingInFlight = false;

  ProfileOverviewNotifier([ProfileRepository? repository])
      : _repository = repository ?? ProfileRepositoryImpl.instance,
        super(const ProfileOverviewState()) {
    _revisionListener = () {
      refresh(silent: true);
    };
    ProfileRepositoryImpl.stateRevision.addListener(_revisionListener);
    refresh();
  }

  Future<void> refresh({
    UserRole? roleOverride,
    bool forceBackendReload = false,
    bool silent = false,
  }) async {
    if (_loadingInFlight && !forceBackendReload) return;
    _loadingInFlight = true;

    if (!silent) {
      state = state.copyWith(isLoading: true, clearError: true);
    }

    try {
      if (forceBackendReload) {
        await _repository.reloadFromBackend(throwOnError: true);
      }
      final role = roleOverride ?? await _repository.resolveActiveRole();
      final overview = await _repository.getProfileOverview(role: role);
      if (!mounted) return;
      state = ProfileOverviewState(
        activeRole: role,
        overview: overview,
        isLoading: false,
        errorMessage: overview.fetchFailed ? overview.errorMessage : null,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: AppErrorHandler.friendlyMessage(
          e,
          context: ErrorUiContext.profileLoad,
          operation: 'profile.overview',
        ),
      );
    } finally {
      _loadingInFlight = false;
    }
  }

  Future<void> switchRole(UserRole role) async {
    await refresh(roleOverride: role);
  }

  @override
  void dispose() {
    ProfileRepositoryImpl.stateRevision.removeListener(_revisionListener);
    super.dispose();
  }
}

final profileOverviewProvider =
    StateNotifierProvider<ProfileOverviewNotifier, ProfileOverviewState>((ref) {
  return ProfileOverviewNotifier();
});
