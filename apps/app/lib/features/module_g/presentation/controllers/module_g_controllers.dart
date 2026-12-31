import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../data/datasources/module_g_local_datasource.dart';
import '../../data/datasources/module_g_remote_datasource.dart';
import '../../domain/entities/module_g_entities.dart';

final moduleGRemoteDataSourceProvider = Provider<ModuleGRemoteDataSource>((ref) {
  return ModuleGRemoteDataSource();
});

final moduleGLocalDataSourceProvider = Provider<ModuleGLocalDataSource>((ref) {
  return ModuleGLocalDataSource();
});

// =============================================================================
// 1. User Role & Eligibility Context
// =============================================================================

final moduleGRoleContextProvider = FutureProvider<UserRoleContext>((ref) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  String? preferredRole;
  try {
    final repo = ProfileRepositoryImpl.currentInstanceIfCreated;
    if (repo != null &&
        repo.hasFetchedFromBackend &&
        repo.authoritativeRoles.isNotEmpty) {
      preferredRole = (await repo.resolveActiveRole()).apiValue;
    }
  } catch (_) {}
  return ds.getCurrentUserRoleContext(preferredActiveRole: preferredRole);
});

// =============================================================================
// 2. Taxonomy Providers (Categories & Skills)
// =============================================================================

final taxonomyCategoriesProvider = FutureProvider<List<TaxonomyCategory>>((ref) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getCategories();
});

final taxonomySkillsProvider = FutureProvider<List<TaxonomySkill>>((ref) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getSkills();
});

// =============================================================================
// 3. Discovery Assignments (G01 Work & G02 Search/Filters)
// =============================================================================

@immutable
class AssignmentDiscoveryState {
  final AssignmentSearchFilter filter;
  final List<AssignmentEntity> items;
  final String? nextCursor;
  final bool hasMore;
  final bool isLoading;
  final bool isLoadingMore;
  final bool isOfflineFallback;
  final DateTime? lastSyncedAt;
  final String? errorMessage;

  const AssignmentDiscoveryState({
    this.filter = const AssignmentSearchFilter(),
    this.items = const [],
    this.nextCursor,
    this.hasMore = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.isOfflineFallback = false,
    this.lastSyncedAt,
    this.errorMessage,
  });

  List<AssignmentEntity> get sortedItems {
    if (filter.sortBy == 'budgetHigh') {
      final copy = List<AssignmentEntity>.from(items);
      copy.sort((a, b) => b.budgetMaxMinor.compareTo(a.budgetMaxMinor));
      return copy;
    }
    if (filter.sortBy == 'deadlineSoon') {
      final copy = List<AssignmentEntity>.from(items);
      copy.sort((a, b) => a.deadline.compareTo(b.deadline));
      return copy;
    }
    return items;
  }

  AssignmentDiscoveryState copyWith({
    AssignmentSearchFilter? filter,
    List<AssignmentEntity>? items,
    String? nextCursor,
    bool clearNextCursor = false,
    bool? hasMore,
    bool? isLoading,
    bool? isLoadingMore,
    bool? isOfflineFallback,
    DateTime? lastSyncedAt,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AssignmentDiscoveryState(
      filter: filter ?? this.filter,
      items: items ?? this.items,
      nextCursor: clearNextCursor ? null : (nextCursor ?? this.nextCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      isOfflineFallback: isOfflineFallback ?? this.isOfflineFallback,
      lastSyncedAt: lastSyncedAt ?? this.lastSyncedAt,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AssignmentDiscoveryNotifier extends StateNotifier<AssignmentDiscoveryState> {
  final ModuleGRemoteDataSource _remote;
  final ModuleGLocalDataSource _local;
  Timer? _debounce;
  CancelToken? _activeCancel;
  int _generation = 0;

  AssignmentDiscoveryNotifier(this._remote, this._local)
      : super(const AssignmentDiscoveryState()) {
    fetchInitial();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _activeCancel?.cancel();
    super.dispose();
  }

  Future<void> fetchInitial({AssignmentSearchFilter? overrideFilter}) async {
    final activeFilter = overrideFilter ?? state.filter;
    final gen = ++_generation;
    _activeCancel?.cancel();
    _activeCancel = CancelToken();

    state = state.copyWith(
      filter: activeFilter,
      isLoading: true,
      isOfflineFallback: false,
      clearError: true,
      clearNextCursor: true,
    );

    try {
      final result = await _remote.searchDiscoveryAssignments(
        activeFilter,
        cancelToken: _activeCancel,
      );
      if (!mounted || gen != _generation) return;
      if (!activeFilter.hasAnyFilter) {
        await _local.cacheDiscoveryAssignments(result.items);
      }
      if (!mounted || gen != _generation) return;
      state = state.copyWith(
        items: result.items,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
        isLoading: false,
        isOfflineFallback: false,
        lastSyncedAt: DateTime.now(),
        clearError: true,
      );
    } on DioException catch (e) {
      if (e.type == DioExceptionType.cancel || !mounted || gen != _generation) {
        return;
      }
      await _handleLoadError(e, activeFilter, gen);
    } catch (e) {
      if (!mounted || gen != _generation) return;
      await _handleLoadError(e, activeFilter, gen);
    }
  }

  Future<void> _handleLoadError(
    Object error,
    AssignmentSearchFilter activeFilter,
    int gen,
  ) async {
    if (!activeFilter.hasAnyFilter) {
      final cached = await _local.getCachedDiscoveryAssignments();
      if (!mounted || gen != _generation) return;
      if (cached.items.isNotEmpty) {
        state = state.copyWith(
          items: cached.items,
          hasMore: false,
          isLoading: false,
          isOfflineFallback: true,
          lastSyncedAt: cached.cachedAt,
          errorMessage: AppErrorHandler.friendlyMessage(
            error,
            operation: 'module_g.discovery.assignments',
          ),
        );
        return;
      }
    }
    if (!mounted || gen != _generation) return;
    state = state.copyWith(
      isLoading: false,
      errorMessage: AppErrorHandler.friendlyMessage(
        error,
        operation: 'module_g.discovery.assignments',
      ),
    );
  }

  Future<void> loadMore() async {
    if (state.isLoadingMore || !state.hasMore || state.nextCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true);
    try {
      final result = await _remote.searchDiscoveryAssignments(
        state.filter,
        cursor: state.nextCursor,
      );
      final merged = [...state.items, ...result.items];
      state = state.copyWith(
        items: merged,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
        isLoadingMore: false,
      );
    } catch (e) {
      state = state.copyWith(
        isLoadingMore: false,
        errorMessage: AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.discovery.loadMore',
        ),
      );
    }
  }

  void searchWithDebounce(String query) {
    final nextFilter = state.filter.copyWith(query: query);
    state = state.copyWith(filter: nextFilter);
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      fetchInitial(overrideFilter: nextFilter);
    });
  }

  Future<void> applyFilter(AssignmentSearchFilter nextFilter) async {
    await fetchInitial(overrideFilter: nextFilter);
  }

  Future<void> clearFilters() async {
    await fetchInitial(overrideFilter: const AssignmentSearchFilter());
  }

  Future<void> refresh() => fetchInitial();

  void setSort(String sortBy) {
    state = state.copyWith(filter: state.filter.copyWith(sortBy: sortBy));
  }
}

final assignmentDiscoveryProvider = StateNotifierProvider<
    AssignmentDiscoveryNotifier, AssignmentDiscoveryState>((ref) {
  final remote = ref.watch(moduleGRemoteDataSourceProvider);
  final local = ref.watch(moduleGLocalDataSourceProvider);
  return AssignmentDiscoveryNotifier(remote, local);
});

/// Dedicated search & filter state for G02 so G01 Discovery Work keeps its own clean state.
final g02AssignmentSearchProvider = StateNotifierProvider<
    AssignmentDiscoveryNotifier, AssignmentDiscoveryState>((ref) {
  final remote = ref.watch(moduleGRemoteDataSourceProvider);
  final local = ref.watch(moduleGLocalDataSourceProvider);
  return AssignmentDiscoveryNotifier(remote, local);
});

// =============================================================================
// 4. Brand My Briefs (G04)
// =============================================================================

@immutable
class BrandMyBriefsState {
  final List<AssignmentEntity> briefs;
  final ModuleGAssignmentStatus selectedStatus;
  final bool isLoading;
  final String? errorMessage;

  const BrandMyBriefsState({
    this.briefs = const [],
    this.selectedStatus = ModuleGAssignmentStatus.published,
    this.isLoading = false,
    this.errorMessage,
  });

  List<AssignmentEntity> get filteredBriefs =>
      briefs.where((b) => b.status == selectedStatus).toList();

  int countForStatus(ModuleGAssignmentStatus status) =>
      briefs.where((b) => b.status == status).length;

  BrandMyBriefsState copyWith({
    List<AssignmentEntity>? briefs,
    ModuleGAssignmentStatus? selectedStatus,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return BrandMyBriefsState(
      briefs: briefs ?? this.briefs,
      selectedStatus: selectedStatus ?? this.selectedStatus,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class BrandMyBriefsNotifier extends StateNotifier<BrandMyBriefsState> {
  final ModuleGRemoteDataSource _remote;
  int _generation = 0;

  BrandMyBriefsNotifier(this._remote) : super(const BrandMyBriefsState()) {
    loadBriefs();
  }

  Future<void> loadBriefs() async {
    final gen = ++_generation;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final list = await _remote.getMyBrandAssignments();
      if (!mounted || gen != _generation) return;
      state = state.copyWith(briefs: list, isLoading: false);
    } catch (e) {
      if (!mounted || gen != _generation) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.brand.myBriefs',
        ),
      );
    }
  }

  void setStatusTab(ModuleGAssignmentStatus status) {
    state = state.copyWith(selectedStatus: status);
  }
}

final brandMyBriefsProvider =
    StateNotifierProvider<BrandMyBriefsNotifier, BrandMyBriefsState>((ref) {
  final remote = ref.watch(moduleGRemoteDataSourceProvider);
  return BrandMyBriefsNotifier(remote);
});

/// Authoritative set of assignment IDs owned by the currently authenticated brand
/// (from GET /api/v1/assignments/mine). Empty immediately for non-brand users.
final brandOwnedAssignmentIdsProvider = FutureProvider<Set<String>>((ref) async {
  final roleContext = await ref.watch(moduleGRoleContextProvider.future);
  if (!roleContext.canCreateBrandAssignment) {
    return const <String>{};
  }
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  final owned = await ds.getMyBrandAssignments(hydrateCounts: false);
  return owned.map((a) => a.id).where((id) => id.isNotEmpty).toSet();
});

// =============================================================================
// 5. Assignment Detail (G03 & G07)
// =============================================================================

final assignmentDetailProvider =
    FutureProvider.family<AssignmentEntity, String>((ref, id) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getAssignmentById(id);
});

// =============================================================================
// 6. Creator My Applications (G04-B)
// =============================================================================

@immutable
class MyApplicationsState {
  final List<ModuleGApplicationEntity> items;
  final String selectedFilter; // 'ALL' | 'SHORTLISTED' | 'SELECTED' | 'PENDING'
  final bool isLoading;
  final String? errorMessage;

  const MyApplicationsState({
    this.items = const [],
    this.selectedFilter = 'ALL',
    this.isLoading = false,
    this.errorMessage,
  });

  List<ModuleGApplicationEntity> get filteredItems {
    switch (selectedFilter) {
      case 'SHORTLISTED':
        return items
            .where((a) => a.status == ModuleGApplicationStatus.shortlisted)
            .toList();
      case 'SELECTED':
        return items
            .where((a) => a.status == ModuleGApplicationStatus.accepted)
            .toList();
      case 'PENDING':
        return items
            .where(
              (a) =>
                  a.status == ModuleGApplicationStatus.submitted ||
                  a.status == ModuleGApplicationStatus.underReview,
            )
            .toList();
      default:
        return items;
    }
  }

  int get activeCount => items
      .where(
        (a) =>
            a.status == ModuleGApplicationStatus.submitted ||
            a.status == ModuleGApplicationStatus.underReview ||
            a.status == ModuleGApplicationStatus.shortlisted,
      )
      .length;

  MyApplicationsState copyWith({
    List<ModuleGApplicationEntity>? items,
    String? selectedFilter,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MyApplicationsState(
      items: items ?? this.items,
      selectedFilter: selectedFilter ?? this.selectedFilter,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MyApplicationsNotifier extends StateNotifier<MyApplicationsState> {
  final ModuleGRemoteDataSource _remote;
  int _generation = 0;

  MyApplicationsNotifier(this._remote) : super(const MyApplicationsState()) {
    load();
  }

  Future<void> load() async {
    final gen = ++_generation;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final apps = await _remote.getMyApplications();
      if (!mounted || gen != _generation) return;
      state = state.copyWith(items: apps, isLoading: false);
    } catch (e) {
      if (!mounted || gen != _generation) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.myApplications',
        ),
      );
    }
  }

  void setFilter(String filter) {
    state = state.copyWith(selectedFilter: filter);
  }

  Future<void> withdraw(String applicationId) async {
    await _remote.withdrawApplication(applicationId);
    await load();
  }
}

final moduleGMyApplicationsProvider =
    StateNotifierProvider<MyApplicationsNotifier, MyApplicationsState>((ref) {
  final remote = ref.watch(moduleGRemoteDataSourceProvider);
  return MyApplicationsNotifier(remote);
});

// =============================================================================
// 7. Brand Applicants Pipeline (G08 & G09)
// =============================================================================

@immutable
class AssignmentApplicantsState {
  final List<ModuleGApplicationEntity> applicants;
  final String tabFilter; // 'ALL' | 'SHORTLISTED' | 'NEW'
  final String sortBy; // 'NEWEST' | 'RATE_LOW' | 'RATING'
  final bool isLoading;
  final bool isForbidden;
  final String? errorMessage;

  const AssignmentApplicantsState({
    this.applicants = const [],
    this.tabFilter = 'ALL',
    this.sortBy = 'NEWEST',
    this.isLoading = false,
    this.isForbidden = false,
    this.errorMessage,
  });

  int get totalCount => applicants.length;
  int get appliedCount => applicants
      .where(
        (a) =>
            a.status == ModuleGApplicationStatus.submitted ||
            a.status == ModuleGApplicationStatus.underReview,
      )
      .length;
  int get shortlistedCount => applicants
      .where((a) => a.status == ModuleGApplicationStatus.shortlisted)
      .length;
  int get acceptedCount => applicants
      .where((a) => a.status == ModuleGApplicationStatus.accepted)
      .length;
  int get rejectedCount => applicants
      .where(
        (a) =>
            a.status == ModuleGApplicationStatus.rejected ||
            a.status == ModuleGApplicationStatus.withdrawn,
      )
      .length;
  bool get hasHiredCreator => acceptedCount > 0;

  List<ModuleGApplicationEntity> get visibleApplicants {
    var list = applicants.where((a) {
      if (tabFilter == 'SHORTLISTED') {
        return a.status == ModuleGApplicationStatus.shortlisted;
      }
      if (tabFilter == 'APPLIED' || tabFilter == 'NEW') {
        return a.status == ModuleGApplicationStatus.submitted ||
            a.status == ModuleGApplicationStatus.underReview;
      }
      if (tabFilter == 'SELECTED') {
        return a.status == ModuleGApplicationStatus.accepted;
      }
      if (tabFilter == 'REJECTED') {
        return a.status == ModuleGApplicationStatus.rejected ||
            a.status == ModuleGApplicationStatus.withdrawn;
      }
      return true;
    }).toList();

    if (sortBy == 'RATE_LOW') {
      list.sort((a, b) => a.proposedRateMinor.compareTo(b.proposedRateMinor));
    } else if (sortBy == 'RATING') {
      list.sort((a, b) {
        final rA = a.applicantProfile?.averageRating ?? -1;
        final rB = b.applicantProfile?.averageRating ?? -1;
        return rB.compareTo(rA);
      });
    } else {
      list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
    }
    return list;
  }

  AssignmentApplicantsState copyWith({
    List<ModuleGApplicationEntity>? applicants,
    String? tabFilter,
    String? sortBy,
    bool? isLoading,
    bool? isForbidden,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AssignmentApplicantsState(
      applicants: applicants ?? this.applicants,
      tabFilter: tabFilter ?? this.tabFilter,
      sortBy: sortBy ?? this.sortBy,
      isLoading: isLoading ?? this.isLoading,
      isForbidden: isForbidden ?? this.isForbidden,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class AssignmentApplicantsNotifier
    extends StateNotifier<AssignmentApplicantsState> {
  final ModuleGRemoteDataSource _remote;
  final String assignmentId;
  int _generation = 0;

  AssignmentApplicantsNotifier(this._remote, this.assignmentId)
      : super(const AssignmentApplicantsState()) {
    load();
  }

  Future<void> load() async {
    final gen = ++_generation;
    state = state.copyWith(isLoading: true, isForbidden: false, clearError: true);
    try {
      final list = await _remote.getAssignmentApplicants(assignmentId);
      if (!mounted || gen != _generation) return;
      state = state.copyWith(applicants: list, isLoading: false, isForbidden: false);
    } on DioException catch (e) {
      if (!mounted || gen != _generation) return;
      final forbidden = e.response?.statusCode == 403 || e.response?.statusCode == 401;
      state = state.copyWith(
        applicants: forbidden ? const [] : state.applicants,
        isLoading: false,
        isForbidden: forbidden,
        errorMessage: forbidden
            ? "You don't have access to manage this brief."
            : AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.applicants',
              ),
      );
    } catch (e) {
      if (!mounted || gen != _generation) return;
      state = state.copyWith(
        isLoading: false,
        isForbidden: false,
        errorMessage: AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.applicants',
        ),
      );
    }
  }

  void setTab(String tab) => state = state.copyWith(tabFilter: tab);

  void setSort(String sortBy) => state = state.copyWith(sortBy: sortBy);

  Future<void> shortlist(String applicationId) async {
    await _remote.updateApplicationStatus(
      applicationId,
      status: 'SHORTLISTED',
      reason: 'SHORTLISTED_BY_BRAND',
    );
    await load();
  }

  Future<void> reject(String applicationId, {String? reason}) async {
    await _remote.updateApplicationStatus(
      applicationId,
      status: 'REJECTED',
      reason: reason,
    );
    await load();
  }
}

final assignmentApplicantsProvider = StateNotifierProvider.family<
    AssignmentApplicantsNotifier, AssignmentApplicantsState, String>(
  (ref, assignmentId) {
    final remote = ref.watch(moduleGRemoteDataSourceProvider);
    return AssignmentApplicantsNotifier(remote, assignmentId);
  },
);

// =============================================================================
// 8. Projects, Escrow, Disputes & Reviews (G10 - G15)
// =============================================================================

final myProjectsProvider =
    FutureProvider.family<List<ModuleGProjectEntity>, String?>(
        (ref, role) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.listProjects(role: role);
});

final projectDetailProvider =
    FutureProvider.family<ModuleGProjectEntity, String>((ref, projectId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getProjectById(projectId);
});

final projectEscrowProvider =
    FutureProvider.family<EscrowBalanceEntity, String>((ref, projectId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getProjectEscrowBalance(projectId);
});

final projectSimulatedReceiptsProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>(
        (ref, projectId) async {
  final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;
  final local = ref.watch(moduleGLocalDataSourceProvider);
  return local.getSimulatedPaymentReceipts(
    projectId,
    userId: roleContext?.userId,
  );
});

final projectDisputesProvider =
    FutureProvider.family<List<ModuleGDisputeEntity>, String>(
        (ref, projectId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.listDisputes(projectId: projectId);
});

final disputeDetailProvider =
    FutureProvider.family<ModuleGDisputeEntity, String>((ref, disputeId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getDisputeById(disputeId);
});

final projectReviewsProvider =
    FutureProvider.family<List<ProjectReviewEntity>, String>(
        (ref, projectId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.getProjectReviews(projectId);
});

final projectCancellationsProvider =
    FutureProvider.family<List<ProjectCancellationEntity>, String>(
        (ref, projectId) async {
  final ds = ref.watch(moduleGRemoteDataSourceProvider);
  return ds.listProjectCancellations(projectId);
});
