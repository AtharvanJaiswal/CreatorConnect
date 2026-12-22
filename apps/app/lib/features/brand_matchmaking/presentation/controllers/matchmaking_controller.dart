import 'dart:async';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../discovery/domain/entities/discovery_entities.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';
import '../../data/repositories/matchmaking_repository.dart';
import '../../data/services/matchmaking_ranking_service.dart';
import '../../data/services/natural_language_query_parser.dart';
import '../../data/services/voice_input_service.dart';

final voiceInputServiceProvider = Provider<VoiceInputService>((ref) {
  return DeviceVoiceInputService();
});

final matchmakingRepositoryProvider = Provider<MatchmakingRepository>((ref) {
  return MatchmakingRepositoryImpl();
});

@immutable
class MatchmakingState {
  final MatchSearchPhase phase;
  final String loadingStageLabel;
  final String promptDraft;
  final String activePrompt;
  final int requestedCount;
  final SearchRequirements requirements;
  final ParsedQuery? lastParsedQuery;
  final List<SearchConversationMessage> conversation;
  final List<ProfileCardModel> loadedCards;
  final Map<String, PublicProfileModel> enrichedProfiles;
  final List<CreatorMatch> primaryMatches;
  final List<CreatorMatch> potentialMatches;
  final MatchSortOption sortBy;
  final Set<String> selectedCompareIds;
  final Map<String, bool> expandedWhyIds;
  final bool isRestoredHistory;
  final DateTime? snapshotRestoredAt;
  final bool isEnriching;
  final bool cappedAtApiLimit;
  final String? errorMessage;

  const MatchmakingState({
    this.phase = MatchSearchPhase.idle,
    this.loadingStageLabel = 'Understanding requirements',
    this.promptDraft = '',
    this.activePrompt = '',
    this.requestedCount = 6,
    this.requirements = const SearchRequirements(resultCount: 6),
    this.lastParsedQuery,
    this.conversation = const [],
    this.loadedCards = const [],
    this.enrichedProfiles = const {},
    this.primaryMatches = const [],
    this.potentialMatches = const [],
    this.sortBy = MatchSortOption.bestMatch,
    this.selectedCompareIds = const {},
    this.expandedWhyIds = const {},
    this.isRestoredHistory = false,
    this.snapshotRestoredAt,
    this.isEnriching = false,
    this.cappedAtApiLimit = false,
    this.errorMessage,
  });

  List<CreatorMatch> get allDisplayedMatches => [
    ...primaryMatches,
    ...potentialMatches,
  ];

  bool get isIdle => phase == MatchSearchPhase.idle;
  bool get isLoading => phase == MatchSearchPhase.loading;

  MatchmakingState copyWith({
    MatchSearchPhase? phase,
    String? loadingStageLabel,
    String? promptDraft,
    String? activePrompt,
    int? requestedCount,
    SearchRequirements? requirements,
    ParsedQuery? lastParsedQuery,
    bool clearLastParsed = false,
    List<SearchConversationMessage>? conversation,
    List<ProfileCardModel>? loadedCards,
    Map<String, PublicProfileModel>? enrichedProfiles,
    List<CreatorMatch>? primaryMatches,
    List<CreatorMatch>? potentialMatches,
    MatchSortOption? sortBy,
    Set<String>? selectedCompareIds,
    Map<String, bool>? expandedWhyIds,
    bool? isRestoredHistory,
    DateTime? snapshotRestoredAt,
    bool clearSnapshotTime = false,
    bool? isEnriching,
    bool? cappedAtApiLimit,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MatchmakingState(
      phase: phase ?? this.phase,
      loadingStageLabel: loadingStageLabel ?? this.loadingStageLabel,
      promptDraft: promptDraft ?? this.promptDraft,
      activePrompt: activePrompt ?? this.activePrompt,
      requestedCount: requestedCount ?? this.requestedCount,
      requirements: requirements ?? this.requirements,
      lastParsedQuery: clearLastParsed
          ? null
          : (lastParsedQuery ?? this.lastParsedQuery),
      conversation: conversation ?? this.conversation,
      loadedCards: loadedCards ?? this.loadedCards,
      enrichedProfiles: enrichedProfiles ?? this.enrichedProfiles,
      primaryMatches: primaryMatches ?? this.primaryMatches,
      potentialMatches: potentialMatches ?? this.potentialMatches,
      sortBy: sortBy ?? this.sortBy,
      selectedCompareIds: selectedCompareIds ?? this.selectedCompareIds,
      expandedWhyIds: expandedWhyIds ?? this.expandedWhyIds,
      isRestoredHistory: isRestoredHistory ?? this.isRestoredHistory,
      snapshotRestoredAt: clearSnapshotTime
          ? null
          : (snapshotRestoredAt ?? this.snapshotRestoredAt),
      isEnriching: isEnriching ?? this.isEnriching,
      cappedAtApiLimit: cappedAtApiLimit ?? this.cappedAtApiLimit,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MatchmakingController extends StateNotifier<MatchmakingState> {
  final MatchmakingRepository _repo;
  final Ref _ref;
  CancelToken? _activeCancel;
  int _generation = 0;
  String _currentOwnerUserId = '';

  MatchmakingController(this._repo, this._ref)
    : super(const MatchmakingState());

  @override
  void dispose() {
    _activeCancel?.cancel();
    super.dispose();
  }

  Future<String> _resolveOwnerUserId() async {
    final roleCtx = _ref.read(moduleGRoleContextProvider).valueOrNull;
    if (roleCtx != null && roleCtx.userId.isNotEmpty) {
      if (_currentOwnerUserId != roleCtx.userId) {
        if (_currentOwnerUserId.isNotEmpty) {
          resetForNewUser(roleCtx.userId);
        }
        _currentOwnerUserId = roleCtx.userId;
      }
      return roleCtx.userId;
    }
    final stored =
        await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
        await AuthLocalDataSource().getCurrentUserId() ??
        '';
    if (stored.isNotEmpty && _currentOwnerUserId != stored) {
      if (_currentOwnerUserId.isNotEmpty) {
        resetForNewUser(stored);
      }
      _currentOwnerUserId = stored;
    }
    return stored;
  }

  void resetForNewUser(String nextUserId) {
    _activeCancel?.cancel();
    _generation++;
    _repo.clearSessionCache();
    _currentOwnerUserId = nextUserId;
    state = const MatchmakingState();
  }

  void setPromptDraft(String text) {
    state = state.copyWith(promptDraft: text, clearError: true);
  }

  void setRequestedCount(int count) {
    final clamped = count.clamp(1, 30);
    state = state.copyWith(
      requestedCount: clamped,
      requirements: state.requirements.copyWith(resultCount: clamped),
    );
    if (!state.isIdle && !state.isLoading) {
      _reRankLoadedOrRefetch(state.requirements.copyWith(resultCount: clamped));
    }
  }

  void startNewSearch() {
    _activeCancel?.cancel();
    _generation++;
    state = MatchmakingState(
      requestedCount: state.requestedCount,
      requirements: SearchRequirements(resultCount: state.requestedCount),
    );
  }

  void cancelActiveSearch() {
    _activeCancel?.cancel();
    _generation++;
    if (state.conversation.isEmpty) {
      state = state.copyWith(phase: MatchSearchPhase.idle);
    } else if (state.loadedCards.isNotEmpty) {
      state = state.copyWith(
        phase: state.primaryMatches.length < state.requirements.resultCount
            ? MatchSearchPhase.partialResults
            : MatchSearchPhase.success,
        isEnriching: false,
      );
    } else {
      state = state.copyWith(phase: MatchSearchPhase.idle);
    }
  }

  Future<void> submitPrompt(
    String rawPrompt, {
    SearchRequirements? overrideRequirements,
  }) async {
    final ownerId = await _resolveOwnerUserId();
    final parsed = overrideRequirements != null
        ? ParsedQuery(
            rawPrompt: rawPrompt,
            requirements: overrideRequirements,
            requiredFilters: overrideRequirements
                .toChips()
                .where((c) => c.level == RequirementLevel.required)
                .toList(),
            preferredFilters: overrideRequirements
                .toChips()
                .where((c) => c.level == RequirementLevel.preferred)
                .toList(),
          )
        : NaturalLanguageQueryParser.parse(
            rawPrompt,
            defaultCount: state.requestedCount,
            seedRequirements: _seedOnlyQuickFilters(state.requirements),
          );

    if (parsed.validationError != null) {
      state = state.copyWith(
        lastParsedQuery: parsed,
        errorMessage: parsed.validationError,
      );
      return;
    }

    final req = parsed.requirements;
    final userMsg = SearchConversationMessage(
      id: 'u_${DateTime.now().microsecondsSinceEpoch}',
      isBrand: true,
      text: rawPrompt.trim(),
      timestamp: DateTime.now(),
    );

    if (parsed.clarificationQuestions.isNotEmpty &&
        overrideRequirements == null &&
        parsed.unresolvedTerms.isNotEmpty) {
      final aiClarify = SearchConversationMessage(
        id: 'a_${DateTime.now().microsecondsSinceEpoch}',
        isBrand: false,
        text: parsed.clarificationQuestions.first,
        timestamp: DateTime.now(),
      );
      state = state.copyWith(
        phase: MatchSearchPhase.clarificationRequired,
        activePrompt: rawPrompt.trim(),
        promptDraft: rawPrompt.trim(),
        requirements: req,
        lastParsedQuery: parsed,
        conversation: [userMsg, aiClarify],
        clearError: true,
      );
      return;
    }

    await _executeSearch(
      promptText: rawPrompt.trim(),
      requirements: req,
      parsedQuery: parsed,
      ownerId: ownerId,
      appendConversation: [userMsg],
      replaceConversation: true,
    );
  }

  /// Applies only pre-set quick filters when the brand starts fresh from idle.
  SearchRequirements? _seedOnlyQuickFilters(SearchRequirements current) {
    if (state.isIdle) {
      if (current.category == null &&
          current.city == null &&
          current.platforms.isEmpty &&
          current.budget == null &&
          current.audience == null &&
          !current.requireVerified &&
          !current.requirePortfolio &&
          !current.isRemote &&
          current.minRating == null) {
        return null;
      }
      return current;
    }
    return null;
  }

  Future<void> refineSearch(String followUpPrompt) async {
    final ownerId = await _resolveOwnerUserId();
    final refined = NaturalLanguageQueryParser.applyRefinement(
      state.requirements,
      followUpPrompt,
    );
    if (refined.validationError != null) {
      state = state.copyWith(errorMessage: refined.validationError);
      return;
    }

    final msg = SearchConversationMessage(
      id: 'u_${DateTime.now().microsecondsSinceEpoch}',
      isBrand: true,
      text: followUpPrompt.trim(),
      timestamp: DateTime.now(),
    );

    await _executeSearch(
      promptText: followUpPrompt.trim(),
      requirements: refined.requirements,
      parsedQuery: refined,
      ownerId: ownerId,
      appendConversation: [msg],
      replaceConversation: false,
    );
  }

  Future<void> applyUpdatedRequirements(
    SearchRequirements nextRequirements, {
    String? systemSummaryNote,
  }) async {
    final ownerId = await _resolveOwnerUserId();
    final parsed = ParsedQuery(
      rawPrompt: state.activePrompt,
      requirements: nextRequirements,
      requiredFilters: nextRequirements
          .toChips()
          .where((c) => c.level == RequirementLevel.required)
          .toList(),
      preferredFilters: nextRequirements
          .toChips()
          .where((c) => c.level == RequirementLevel.preferred)
          .toList(),
    );

    final notes = <SearchConversationMessage>[];
    if (systemSummaryNote != null && systemSummaryNote.isNotEmpty) {
      notes.add(
        SearchConversationMessage(
          id: 'u_${DateTime.now().microsecondsSinceEpoch}',
          isBrand: true,
          text: systemSummaryNote,
          timestamp: DateTime.now(),
        ),
      );
    }

    await _executeSearch(
      promptText: state.activePrompt.isNotEmpty
          ? state.activePrompt
          : NaturalLanguageQueryParser.summarizeTitle('', nextRequirements),
      requirements: nextRequirements,
      parsedQuery: parsed,
      ownerId: ownerId,
      appendConversation: notes,
      replaceConversation: false,
    );
  }

  Future<void> toggleRequirementLevel(String chipId) async {
    var req = state.requirements;
    RequirementLevel flip(RequirementLevel l) => l == RequirementLevel.required
        ? RequirementLevel.preferred
        : RequirementLevel.required;

    switch (chipId) {
      case 'category':
        req = req.copyWith(categoryLevel: flip(req.categoryLevel));
      case 'city':
        req = req.copyWith(cityLevel: flip(req.cityLevel));
      case 'platform':
        req = req.copyWith(platformLevel: flip(req.platformLevel));
      case 'audience':
        if (req.audience != null) {
          req = req.copyWith(
            audience: req.audience!.copyWith(level: flip(req.audience!.level)),
          );
        }
      case 'budget':
        if (req.budget != null) {
          req = req.copyWith(
            budget: req.budget!.copyWith(level: flip(req.budget!.level)),
          );
        }
      default:
        return;
    }

    await applyUpdatedRequirements(req);
  }

  void resolveBudgetUnit(RateUnit chosenUnit) {
    final budget = state.requirements.budget;
    if (budget == null) return;
    final updated = state.requirements.copyWith(
      budget: budget.copyWith(
        unit: chosenUnit,
        needsUnitClarification: false,
      ),
    );
    applyUpdatedRequirements(
      updated,
      systemSummaryNote: 'Budget clarified as ${chosenUnit.displayLabel}.',
    );
  }

  void setSortOption(MatchSortOption option) {
    state = state.copyWith(sortBy: option);
    final ranked = MatchmakingRankingService.rank(
      cards: state.loadedCards,
      enrichedProfiles: state.enrichedProfiles,
      req: state.requirements,
      sortBy: option,
    );
    state = state.copyWith(
      primaryMatches: ranked.primaryMatches,
      potentialMatches: ranked.potentialMatches,
    );
  }

  void toggleCompareSelection(String userId) {
    final current = Set<String>.from(state.selectedCompareIds);
    if (current.contains(userId)) {
      current.remove(userId);
    } else if (current.length < 4) {
      current.add(userId);
    }
    state = state.copyWith(selectedCompareIds: current);
  }

  void clearCompareSelection() {
    state = state.copyWith(selectedCompareIds: const {});
  }

  void toggleWhyExpanded(String userId) {
    final next = Map<String, bool>.from(state.expandedWhyIds);
    next[userId] = !(next[userId] ?? false);
    state = state.copyWith(expandedWhyIds: next);
  }

  Future<void> retryLastSearch() async {
    if (state.activePrompt.trim().isNotEmpty) {
      await applyUpdatedRequirements(state.requirements);
    }
  }

  Future<void> restoreFromHistory(
    SearchHistoryEntry entry, {
    bool refreshLive = true,
  }) async {
    final ownerId = await _resolveOwnerUserId();
    final msg = SearchConversationMessage(
      id: 'u_hist_${entry.id}',
      isBrand: true,
      text: entry.prompt,
      timestamp: entry.createdAt,
    );
    state = state.copyWith(
      activePrompt: entry.prompt,
      requestedCount: entry.requestedCount,
      requirements: entry.requirements,
      conversation: [msg],
      isRestoredHistory: true,
      snapshotRestoredAt: entry.updatedAt,
      clearError: true,
    );
    if (refreshLive) {
      await _executeSearch(
        promptText: entry.prompt,
        requirements: entry.requirements,
        parsedQuery: NaturalLanguageQueryParser.parse(
          entry.prompt,
          defaultCount: entry.requestedCount,
        ),
        ownerId: ownerId,
        appendConversation: const [],
        replaceConversation: false,
        saveToHistory: false,
      );
    }
  }

  Future<void> _reRankLoadedOrRefetch(SearchRequirements req) async {
    await applyUpdatedRequirements(req);
  }

  Future<void> _executeSearch({
    required String promptText,
    required SearchRequirements requirements,
    required ParsedQuery parsedQuery,
    required String ownerId,
    required List<SearchConversationMessage> appendConversation,
    required bool replaceConversation,
    bool saveToHistory = true,
  }) async {
    _activeCancel?.cancel();
    _activeCancel = CancelToken();
    final cancelToken = _activeCancel!;
    final gen = ++_generation;

    final nextConversation = replaceConversation
        ? appendConversation
        : [...state.conversation, ...appendConversation];

    state = state.copyWith(
      phase: MatchSearchPhase.loading,
      loadingStageLabel: 'Understanding requirements',
      activePrompt: promptText,
      requestedCount: requirements.resultCount,
      requirements: requirements,
      lastParsedQuery: parsedQuery,
      conversation: nextConversation,
      isEnriching: true,
      clearError: true,
    );

    try {
      await Future<void>.delayed(const Duration(milliseconds: 90));
      if (!mounted || gen != _generation || cancelToken.isCancelled) return;
      state = state.copyWith(loadingStageLabel: 'Searching creator profiles');

      final fetchRes = await _repo.fetchCandidates(
        requirements: requirements,
        cancelToken: cancelToken,
      );
      if (!mounted || gen != _generation || cancelToken.isCancelled) return;

      // Also fallback silently without strict city if zero cards came back and city was strict
      var cards = fetchRes.cards;
      var widenedForPotential = false;
      if (cards.isEmpty &&
          requirements.city != null &&
          requirements.city!.isNotEmpty) {
        final broadFetch = await _repo.fetchCandidates(
          requirements: requirements.copyWith(
            cityLevel: RequirementLevel.preferred,
          ),
          cancelToken: cancelToken,
        );
        if (!mounted || gen != _generation || cancelToken.isCancelled) return;
        cards = broadFetch.cards;
        widenedForPotential = cards.isNotEmpty;
      }

      if (cards.isEmpty) {
        final aiEmptyMsg = SearchConversationMessage(
          id: 'a_${DateTime.now().microsecondsSinceEpoch}',
          isBrand: false,
          text:
              'I searched the live directory but found no close creator profiles matching those filters yet.',
          timestamp: DateTime.now(),
        );
        state = state.copyWith(
          phase: MatchSearchPhase.empty,
          loadedCards: const [],
          enrichedProfiles: const {},
          primaryMatches: const [],
          potentialMatches: const [],
          isEnriching: false,
          cappedAtApiLimit: fetchRes.cappedAtApiLimit,
          conversation: [...nextConversation, aiEmptyMsg],
        );
        return;
      }

      // First immediate pass with card data so UI stays snappy
      final cardOnlyRanked = MatchmakingRankingService.rank(
        cards: cards,
        enrichedProfiles: state.enrichedProfiles,
        req: requirements,
        sortBy: state.sortBy,
      );

      state = state.copyWith(
        loadingStageLabel: 'Ranking suitability & verifying details',
        loadedCards: cards,
        primaryMatches: cardOnlyRanked.primaryMatches,
        potentialMatches: cardOnlyRanked.potentialMatches,
        cappedAtApiLimit: fetchRes.cappedAtApiLimit,
      );

      // Enrich top candidates via GET /api/v1/profile/:id for real socialLinks, rating & portfolio
      final enriched = await _repo.enrichTopCandidates(
        candidates: cards,
        requirements: requirements,
        ownerUserId: ownerId,
        maxToEnrich: (requirements.resultCount * 2).clamp(6, 12),
        cancelToken: cancelToken,
      );
      if (!mounted || gen != _generation || cancelToken.isCancelled) return;

      final mergedEnriched = {
        ...state.enrichedProfiles,
        ...enriched,
      };

      final finalRanked = MatchmakingRankingService.rank(
        cards: cards,
        enrichedProfiles: mergedEnriched,
        req: requirements,
        sortBy: state.sortBy,
      );

      final hasAny =
          finalRanked.primaryMatches.isNotEmpty ||
          finalRanked.potentialMatches.isNotEmpty;

      final phase = !hasAny
          ? MatchSearchPhase.empty
          : (finalRanked.primaryMatches.length < requirements.resultCount
              ? MatchSearchPhase.partialResults
              : MatchSearchPhase.success);

      final summaryText = !hasAny
          ? 'None of the loaded profiles satisfied your required filters.'
          : widenedForPotential
              ? 'Found ${finalRanked.potentialMatches.length} potential matches in nearby cities while checking broader locations.'
              : finalRanked.primaryMatches.length < requirements.resultCount
                  ? 'Showing ${finalRanked.primaryMatches.length} confirmed matches (${finalRanked.potentialMatches.length} potential matches below) from ${cards.length} loaded profiles.'
                  : 'Found ${finalRanked.primaryMatches.length} creator matches ranked from ${cards.length} loaded profiles.';

      final aiMsg = SearchConversationMessage(
        id: 'a_${DateTime.now().microsecondsSinceEpoch}',
        isBrand: false,
        text: summaryText,
        timestamp: DateTime.now(),
      );

      state = state.copyWith(
        phase: phase,
        loadedCards: cards,
        enrichedProfiles: mergedEnriched,
        primaryMatches: finalRanked.primaryMatches,
        potentialMatches: finalRanked.potentialMatches,
        conversation: [...nextConversation, aiMsg],
        isEnriching: false,
        cappedAtApiLimit: fetchRes.cappedAtApiLimit,
        isRestoredHistory: false,
        clearSnapshotTime: true,
        clearError: true,
      );

      if (saveToHistory && ownerId.isNotEmpty) {
        final historyEntry = SearchHistoryEntry(
          id: 'hist_${DateTime.now().millisecondsSinceEpoch}',
          ownerUserId: ownerId,
          title: NaturalLanguageQueryParser.summarizeTitle(
            promptText,
            requirements,
          ),
          prompt: promptText,
          requirements: requirements,
          requestedCount: requirements.resultCount,
          lastMatchCount: finalRanked.combined.length,
          matchedUserIds:
              finalRanked.combined.map((m) => m.userId).toList(),
          createdAt: DateTime.now(),
          updatedAt: DateTime.now(),
          isLiveRefreshed: true,
        );
        await _repo.saveSearchHistoryEntry(historyEntry);
        _ref.invalidate(searchHistoryProvider);
      }
    } on DioException catch (e) {
      if (!mounted || gen != _generation || CancelToken.isCancel(e)) return;
      final isOffline =
          e.error is SocketException ||
          e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout;
      state = state.copyWith(
        phase: isOffline ? MatchSearchPhase.offline : MatchSearchPhase.error,
        isEnriching: false,
        errorMessage: isOffline
            ? 'No internet connection or backend unreachable. Your prompt is preserved.'
            : 'Could not load matches right now. Please try again.',
      );
    } catch (e) {
      if (!mounted || gen != _generation) return;
      state = state.copyWith(
        phase: MatchSearchPhase.error,
        isEnriching: false,
        errorMessage: 'Something went wrong while matching creators.',
      );
    }
  }
}

final matchmakingControllerProvider =
    StateNotifierProvider<MatchmakingController, MatchmakingState>((ref) {
      final repo = ref.watch(matchmakingRepositoryProvider);
      return MatchmakingController(repo, ref);
    });

@immutable
class BrandShortlistState {
  final List<SavedCreatorRecord> savedCreators;
  final List<ShortlistCollection> collections;
  final bool isLoading;
  final String? errorMessage;

  const BrandShortlistState({
    this.savedCreators = const [],
    this.collections = const [],
    this.isLoading = false,
    this.errorMessage,
  });

  Set<String> get savedUserIds =>
      savedCreators.map((c) => c.userId).where((id) => id.isNotEmpty).toSet();

  BrandShortlistState copyWith({
    List<SavedCreatorRecord>? savedCreators,
    List<ShortlistCollection>? collections,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return BrandShortlistState(
      savedCreators: savedCreators ?? this.savedCreators,
      collections: collections ?? this.collections,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class BrandShortlistNotifier extends StateNotifier<BrandShortlistState> {
  final MatchmakingRepository _repo;
  final Ref _ref;
  final Set<String> _inFlightIds = {};

  BrandShortlistNotifier(this._repo, this._ref)
    : super(const BrandShortlistState()) {
    refresh();
  }

  Future<void> refresh() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final saved = await _repo.getSavedCreators();
      List<ShortlistCollection> lists = const [];
      try {
        lists = await _repo.getShortlists();
      } catch (_) {}
      if (!mounted) return;
      state = state.copyWith(
        savedCreators: saved,
        collections: lists,
        isLoading: false,
      );
      _ref.read(savedCreatorIdsProvider.notifier).state = saved
          .map((c) => c.userId)
          .where((id) => id.isNotEmpty)
          .toSet();
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Could not load shortlisted creators.',
      );
    }
  }

  Future<bool> toggleSavedCreator(CreatorMatch match) async {
    final targetId = match.userId.isNotEmpty ? match.userId : match.profileId;
    if (targetId.isEmpty || _inFlightIds.contains(targetId)) return false;
    _inFlightIds.add(targetId);

    final currentlySaved = state.savedUserIds.contains(targetId);
    final prevList = state.savedCreators;

    // Optimistic UI update with clean rollback on failure
    if (currentlySaved) {
      state = state.copyWith(
        savedCreators:
            prevList.where((c) => c.userId != targetId).toList(),
      );
    } else {
      state = state.copyWith(
        savedCreators: [
          SavedCreatorRecord(
            userId: targetId,
            name: match.name,
            handle: match.handle,
            avatarUrl: match.avatarUrl,
            city: match.city,
            tagline: match.category,
            startingRate: match.priceInfo.amountInr,
            isVerified: match.isVerified,
          ),
          ...prevList,
        ],
      );
    }

    try {
      final ok = currentlySaved
          ? await _repo.unsaveCreator(targetId)
          : await _repo.saveCreator(targetId);
      if (!ok) {
        state = state.copyWith(savedCreators: prevList);
        return false;
      }
      _ref.read(savedCreatorIdsProvider.notifier).state = state.savedUserIds;
      return true;
    } catch (_) {
      state = state.copyWith(savedCreators: prevList);
      return false;
    } finally {
      _inFlightIds.remove(targetId);
    }
  }

  Future<ShortlistCollection?> createCollection(String name) async {
    final created = await _repo.createShortlist(name: name);
    if (created != null) {
      await refresh();
    }
    return created;
  }

  Future<bool> addCreatorToCollection({
    required String shortlistId,
    required String creatorUserId,
  }) async {
    final ok = await _repo.addCreatorToShortlist(
      shortlistId: shortlistId,
      creatorUserId: creatorUserId,
    );
    if (ok) await refresh();
    return ok;
  }

  Future<bool> removeCreatorFromCollection({
    required String shortlistId,
    required String creatorUserId,
  }) async {
    final ok = await _repo.removeCreatorFromShortlist(
      shortlistId: shortlistId,
      creatorUserId: creatorUserId,
    );
    if (ok) await refresh();
    return ok;
  }

  Future<bool> deleteCollection(String shortlistId) async {
    final ok = await _repo.deleteShortlist(shortlistId);
    if (ok) await refresh();
    return ok;
  }
}

final brandShortlistProvider =
    StateNotifierProvider<BrandShortlistNotifier, BrandShortlistState>((ref) {
      final repo = ref.watch(matchmakingRepositoryProvider);
      return BrandShortlistNotifier(repo, ref);
    });

final searchHistoryProvider =
    FutureProvider<List<SearchHistoryEntry>>((ref) async {
      final repo = ref.watch(matchmakingRepositoryProvider);
      final roleCtx = await ref.watch(moduleGRoleContextProvider.future);
      final ownerId = roleCtx.userId.isNotEmpty
          ? roleCtx.userId
          : (await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
              await AuthLocalDataSource().getCurrentUserId() ??
              '');
      if (ownerId.isEmpty) return const [];
      return repo.loadSearchHistory(ownerId);
    });
