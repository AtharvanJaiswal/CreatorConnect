import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';
import '../bottom_sheets/ai08_filter_bottom_sheet.dart';
import '../controllers/matchmaking_controller.dart';
import '../dialogs/ai12_help_dialog.dart';
import '../widgets/match_creator_card.dart';
import '../widgets/matchmaking_navigation_helper.dart';
import 'ai02_voice_input_sheet.dart';
import 'ai07_search_history_screen.dart';
import 'ai09_shortlist_screen.dart';
import 'ai10_compare_creators_screen.dart';

class MatchmakingRootScreen extends ConsumerStatefulWidget {
  final VoidCallback? onExploreCreators;

  const MatchmakingRootScreen({
    super.key,
    this.onExploreCreators,
  });

  @override
  ConsumerState<MatchmakingRootScreen> createState() =>
      _MatchmakingRootScreenState();
}

class _MatchmakingRootScreenState extends ConsumerState<MatchmakingRootScreen> {
  final TextEditingController _promptCtrl = TextEditingController();
  final TextEditingController _refineCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  static const List<({String icon, Color bg, String text})> _suggestions = [
    (
      icon: '📱',
      bg: AppColors.tintSun,
      text:
          'Find 6 tech creators in Greater Noida with around 10K YouTube subscribers who review smartphones under ₹15,000 per video.',
    ),
    (
      icon: '💄',
      bg: AppColors.tintBlush,
      text:
          'Find 5 beauty & skincare creators in Mumbai who post Instagram Reels under ₹12,000 per creator.',
    ),
    (
      icon: '🎬',
      bg: AppColors.tintLavender,
      text:
          'Find 4 verified lifestyle creators in Delhi NCR with a portfolio under ₹20,000 per creator.',
    ),
    (
      icon: '🎙️',
      bg: AppColors.tintSky,
      text:
          'Find 3 tech & startup podcasters pan-India open to sponsored episodes.',
    ),
    (
      icon: '🏋️',
      bg: AppColors.tintMint,
      text:
          'Find 5 fitness creators in Bengaluru with at least 15K followers and 4.5+ rating.',
    ),
  ];

  @override
  void dispose() {
    _promptCtrl.dispose();
    _refineCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _openVoice({required bool isRefinement}) async {
    final transcript = await Ai02VoiceInputSheet.show(context);
    if (!mounted || transcript == null || transcript.trim().isEmpty) return;
    if (isRefinement) {
      _refineCtrl.text = transcript.trim();
      ref
          .read(matchmakingControllerProvider.notifier)
          .refineSearch(transcript.trim());
      _refineCtrl.clear();
    } else {
      _promptCtrl.text = transcript.trim();
      _promptCtrl.selection = TextSelection.collapsed(
        offset: _promptCtrl.text.length,
      );
      ref
          .read(matchmakingControllerProvider.notifier)
          .setPromptDraft(transcript.trim());
    }
  }

  Future<void> _openFilters(SearchRequirements current) async {
    final updated = await Ai08FilterBottomSheet.show(
      context,
      initialRequirements: current,
    );
    if (!mounted || updated == null) return;
    final st = ref.read(matchmakingControllerProvider);
    if (st.isIdle) {
      await ref.read(matchmakingControllerProvider.notifier).submitPrompt(
            _promptCtrl.text.trim().isNotEmpty
                ? _promptCtrl.text.trim()
                : 'Filtered creator search',
            overrideRequirements: updated,
          );
    } else {
      await ref
          .read(matchmakingControllerProvider.notifier)
          .applyUpdatedRequirements(
            updated,
            systemSummaryNote: 'Updated search filters.',
          );
    }
  }

  Future<void> _openCustomCount(int currentCount) async {
    final next = await Ai15CustomCountDialog.show(
      context,
      initialCount: currentCount,
    );
    if (next != null) {
      ref.read(matchmakingControllerProvider.notifier).setRequestedCount(next);
    }
  }

  Future<void> _openHelp() async {
    final trySample = await Ai12HelpDialog.show(context);
    if (trySample == true && mounted) {
      const sample =
          'Find 6 tech creators in Greater Noida with around 10K YouTube subscribers who review smartphones. My budget is ₹15,000 per creator.';
      _promptCtrl.text = sample;
      ref.read(matchmakingControllerProvider.notifier).setPromptDraft(sample);
      await ref.read(matchmakingControllerProvider.notifier).submitPrompt(sample);
    }
  }

  @override
  Widget build(BuildContext context) {
    final roleAsync = ref.watch(moduleGRoleContextProvider);

    return roleAsync.when(
      loading: () => const Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        body: Center(
          child: CircularProgressIndicator(color: AppColors.textPrimary),
        ),
      ),
      error: (_, __) => Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.lock_outline_rounded, size: 42),
                  const SizedBox(height: 10),
                  const Text(
                    'Brand authorization could not be verified.',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 10),
                  ElevatedButton(
                    onPressed: () => ref.invalidate(moduleGRoleContextProvider),
                    child: const Text('Retry'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
      data: (roleCtx) {
        if (!roleCtx.hasBrandRole) {
          return Scaffold(
            backgroundColor: AppColors.backgroundPrimary,
            body: SafeArea(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Container(
                    padding: const EdgeInsets.all(22),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.business_center_outlined,
                          size: 44,
                          color: AppColors.textPrimary,
                        ),
                        const SizedBox(height: 10),
                        const Text(
                          'Brand Account Required',
                          style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'AI Matchmaking is available exclusively to authorized Brand accounts for hiring creators.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        if (widget.onExploreCreators != null) ...[
                          const SizedBox(height: 14),
                          ElevatedButton(
                            onPressed: widget.onExploreCreators,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              elevation: 0,
                              shape: const StadiumBorder(),
                            ),
                            child: const Text('Go to Discover'),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        }

        return _buildMatchmakingScaffold(context);
      },
    );
  }

  Widget _buildMatchmakingScaffold(BuildContext context) {
    final state = ref.watch(matchmakingControllerProvider);
    final ctrl = ref.read(matchmakingControllerProvider.notifier);
    final shortlistState = ref.watch(brandShortlistProvider);
    final shortlistNotifier = ref.read(brandShortlistProvider.notifier);

    final selectedCompareCreators = state.allDisplayedMatches
        .where((m) => state.selectedCompareIds.contains(m.userId))
        .toList();

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        bottom: false,
        child: Stack(
          children: [
            Column(
              children: [
                // ROOT APP BAR: strictly NO back button at root
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 10, 12, 8),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'AI Matchmaking',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTypography.headingLarge().copyWith(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Text(
                              'Brand Creator Finder',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTypography.caption().copyWith(
                                fontSize: 11.5,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (!state.isIdle)
                        Padding(
                          padding: const EdgeInsets.only(right: 4),
                          child: ActionChip(
                            label: const Text(
                              '+ New',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            backgroundColor: AppColors.surface,
                            side: const BorderSide(color: AppColors.border),
                            onPressed: () {
                              _promptCtrl.clear();
                              _refineCtrl.clear();
                              ctrl.startNewSearch();
                            },
                          ),
                        ),
                      _HeaderActionIcon(
                        icon: Icons.bookmark_border_rounded,
                        badgeCount: shortlistState.savedUserIds.length,
                        tooltip: 'Shortlisted Creators',
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => const Ai09ShortlistScreen(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      _HeaderActionIcon(
                        icon: Icons.history_rounded,
                        tooltip: 'Search History',
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => const Ai07SearchHistoryScreen(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      _HeaderActionIcon(
                        icon: Icons.help_outline_rounded,
                        tooltip: 'Help',
                        onTap: _openHelp,
                      ),
                    ],
                  ),
                ),

                if (state.phase == MatchSearchPhase.offline)
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.fromLTRB(16, 0, 16, 6),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.errorBg,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.error),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.wifi_off_rounded,
                          size: 16,
                          color: AppColors.error,
                        ),
                        const SizedBox(width: 8),
                        const Expanded(
                          child: Text(
                            'Offline — draft preserved. Reconnect to search creators.',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.error,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: ctrl.retryLastSearch,
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  ),

                // SCROLLABLE BODY
                Expanded(
                  child: ListView(
                    controller: _scrollCtrl,
                    padding: EdgeInsets.fromLTRB(
                      16,
                      4,
                      16,
                      state.selectedCompareIds.isNotEmpty ? 150 : 104,
                    ),
                    children: [
                      _HeroCard(
                        isCompact: !state.isIdle,
                        onOpenFilters: () => _openFilters(state.requirements),
                      ),
                      const SizedBox(height: 12),
                      if (state.isIdle) ...[
                        _buildPromptComposer(state, ctrl),
                        const SizedBox(height: 14),
                        _buildCountSelector(state, ctrl),
                        const SizedBox(height: 14),
                        _buildQuickFiltersRow(state),
                        const SizedBox(height: 14),
                        _buildSuggestionsList(ctrl),
                      ] else ...[
                        _buildActiveSearchBody(
                          context,
                          state,
                          ctrl,
                          shortlistState,
                          shortlistNotifier,
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),

            // STICKY COMPARE BAR
            if (!state.isIdle &&
                !state.isLoading &&
                selectedCompareCreators.isNotEmpty)
              Positioned(
                left: 16,
                right: 16,
                bottom: 84,
                child: Material(
                  color: Colors.transparent,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.textPrimary,
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.2),
                          blurRadius: 18,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: SizedBox(
                      width: double.infinity,
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          Text(
                            '${selectedCompareCreators.length} selected',
                            style: const TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                              fontSize: 12.5,
                            ),
                          ),
                          TextButton(
                            onPressed: ctrl.clearCompareSelection,
                            style: TextButton.styleFrom(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                              ),
                              minimumSize: const Size(0, 36),
                            ),
                            child: const Text(
                              'Clear',
                              style: TextStyle(
                                color: Colors.white70,
                                fontSize: 12,
                              ),
                            ),
                          ),
                          ElevatedButton(
                            onPressed: selectedCompareCreators.length >= 2
                                ? () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute<void>(
                                        builder: (_) =>
                                            Ai10CompareCreatorsScreen(
                                          creators: selectedCompareCreators,
                                        ),
                                      ),
                                    );
                                  }
                                : null,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              disabledBackgroundColor: AppColors.disabled,
                              elevation: 0,
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                              minimumSize: const Size(0, 36),
                              shape: const StadiumBorder(),
                            ),
                            child: const Text(
                              'Compare',
                              style: TextStyle(fontWeight: FontWeight.w800),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildPromptComposer(
    MatchmakingState state,
    MatchmakingController ctrl,
  ) {
    final canSend = _promptCtrl.text.trim().isNotEmpty;

    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 12, 10),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: state.errorMessage != null ? AppColors.error : AppColors.border,
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.05),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'DESCRIBE YOUR REQUIREMENT',
            style: AppTypography.label().copyWith(
              color: AppColors.textMuted,
              fontSize: 10,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _promptCtrl,
            minLines: 2,
            maxLines: 6,
            textInputAction: TextInputAction.newline,
            onChanged: (v) {
              setState(() {});
              ctrl.setPromptDraft(v);
            },
            style: AppTypography.bodyMedium(color: AppColors.textPrimary).copyWith(
              fontSize: 14,
              height: 1.45,
            ),
            decoration: const InputDecoration(
              border: InputBorder.none,
              isDense: true,
              contentPadding: EdgeInsets.zero,
              hintText:
                  'Find 6 technology creators in Greater Noida with around 10K YouTube subscribers who review smartphones. My budget is ₹15,000 per creator.',
              hintStyle: TextStyle(color: AppColors.textMuted, fontSize: 13.5),
            ),
          ),
          if (state.errorMessage != null) ...[
            const SizedBox(height: 6),
            Text(
              state.errorMessage!,
              style: const TextStyle(
                color: AppColors.error,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    InkWell(
                      onTap: () => _openCustomCount(state.requestedCount),
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.tintLavender,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.secondary),
                        ),
                        child: Text(
                          '✦ ${state.requestedCount} creators',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF4A377D),
                          ),
                        ),
                      ),
                    ),
                    if (canSend)
                      TextButton(
                        onPressed: () {
                          _promptCtrl.clear();
                          setState(() {});
                          ctrl.setPromptDraft('');
                        },
                        style: TextButton.styleFrom(
                          minimumSize: const Size(0, 34),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        child: const Text(
                          'Clear',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              IconButton(
                onPressed: () => _openVoice(isRefinement: false),
                tooltip: 'Voice input',
                constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                style: IconButton.styleFrom(
                  backgroundColor: AppColors.backgroundSecondary,
                  side: const BorderSide(color: AppColors.border),
                ),
                icon: const Icon(
                  Icons.mic_none_rounded,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(width: 6),
              IconButton(
                onPressed: canSend
                    ? () => ctrl.submitPrompt(_promptCtrl.text)
                    : null,
                tooltip: 'Search creators',
                constraints: const BoxConstraints(minWidth: 46, minHeight: 46),
                style: IconButton.styleFrom(
                  backgroundColor:
                      canSend ? AppColors.primary : AppColors.disabled,
                  foregroundColor: AppColors.textPrimary,
                ),
                icon: const Icon(Icons.arrow_forward_rounded),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCountSelector(
    MatchmakingState state,
    MatchmakingController ctrl,
  ) {
    final counts = [3, 5, 10];
    final isCustom = !counts.contains(state.requestedCount);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Expanded(
              child: Text(
                'How many creators?',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
              ),
            ),
            Flexible(
              child: Text(
                'Subject to available matches',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.end,
                style: AppTypography.caption().copyWith(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final n in counts)
              ChoiceChip(
                label: Text('$n'),
                selected: state.requestedCount == n,
                selectedColor: AppColors.primary,
                labelStyle: TextStyle(
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
                onSelected: (_) => ctrl.setRequestedCount(n),
              ),
            ChoiceChip(
              label: Text(
                isCustom ? 'Custom (${state.requestedCount})' : 'Custom',
              ),
              selected: isCustom,
              selectedColor: AppColors.primary,
              onSelected: (_) => _openCustomCount(state.requestedCount),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildQuickFiltersRow(MatchmakingState state) {
    final r = state.requirements;
    final items = <(String, String)>[
      ('Location', r.isRemote ? 'Remote' : (r.city ?? 'Any')),
      ('Category', r.category ?? 'All'),
      (
        'Platform',
        r.platforms.isEmpty
            ? 'Any'
            : r.platforms.map((p) => p.displayName).join(' + '),
      ),
      ('Audience', r.audience?.chipLabel ?? 'Any'),
      ('Budget', r.budget?.chipLabel ?? 'Any'),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Optional Quick Filters',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
            ),
            TextButton(
              onPressed: () => _openFilters(state.requirements),
              child: const Text(
                'All filters →',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
          ],
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: items
                .map(
                  (it) => Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ActionChip(
                      backgroundColor: AppColors.surface,
                      side: const BorderSide(color: AppColors.border),
                      label: Text('${it.$1} · ${it.$2}'),
                      onPressed: () => _openFilters(state.requirements),
                    ),
                  ),
                )
                .toList(),
          ),
        ),
      ],
    );
  }

  Widget _buildSuggestionsList(MatchmakingController ctrl) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Try a search',
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
            ),
            Text(
              'Tap to edit',
              style: AppTypography.caption().copyWith(
                fontSize: 11,
                color: AppColors.textMuted,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        ..._suggestions.map(
          (s) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: AppColors.border),
            ),
            child: ListTile(
              onTap: () {
                _promptCtrl.text = s.text;
                _promptCtrl.selection = TextSelection.collapsed(
                  offset: s.text.length,
                );
                setState(() {});
                ctrl.setPromptDraft(s.text);
              },
              leading: Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: s.bg,
                  borderRadius: BorderRadius.circular(11),
                ),
                child: Center(
                  child: Text(s.icon, style: const TextStyle(fontSize: 17)),
                ),
              ),
              title: Text(
                s.text,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
              trailing: const Icon(
                Icons.arrow_forward_rounded,
                size: 18,
                color: AppColors.textSecondary,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildActiveSearchBody(
    BuildContext context,
    MatchmakingState state,
    MatchmakingController ctrl,
    BrandShortlistState shortlistState,
    BrandShortlistNotifier shortlistNotifier,
  ) {
    final chips = state.requirements.toChips();
    final unsupported = state.lastParsedQuery?.unsupportedRequirements ?? const [];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (state.isRestoredHistory)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.backgroundSecondary,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.border),
            ),
            child: const Row(
              children: [
                Icon(Icons.history_rounded, size: 16),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Restored saved search · Refreshed against live Discovery data',
                    style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),

        // Inline Conversation Thread
        ...state.conversation.map(
          (msg) => Align(
            alignment:
                msg.isBrand ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              constraints: BoxConstraints(
                maxWidth: MediaQuery.sizeOf(context).width * 0.86,
              ),
              decoration: BoxDecoration(
                color: msg.isBrand ? AppColors.textPrimary : AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: msg.isBrand ? null : Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (!msg.isBrand)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 3),
                      child: Text(
                        '✦ CREATORCONNECT AI',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF4A377D),
                        ),
                      ),
                    ),
                  Text(
                    msg.text,
                    style: TextStyle(
                      fontSize: 13,
                      height: 1.4,
                      color: msg.isBrand ? Colors.white : AppColors.textPrimary,
                      fontWeight:
                          msg.isBrand ? FontWeight.w600 : FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        // Budget Unit Clarification Prompt if ambiguous
        if (state.requirements.budget?.needsUnitClarification == true)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.warningBg,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.warning),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Clarify budget unit for accurate filtering',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    ActionChip(
                      label: const Text('Per creator'),
                      onPressed: () =>
                          ctrl.resolveBudgetUnit(RateUnit.perCreator),
                    ),
                    ActionChip(
                      label: const Text('Per video'),
                      onPressed: () =>
                          ctrl.resolveBudgetUnit(RateUnit.perVideo),
                    ),
                    ActionChip(
                      label: const Text('Total campaign budget'),
                      onPressed: () =>
                          ctrl.resolveBudgetUnit(RateUnit.totalBudget),
                    ),
                  ],
                ),
              ],
            ),
          ),

        // Honest unsupported requirement banner
        if (unsupported.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.tintSky,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.accentSky),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Search Scope Notice',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                ),
                const SizedBox(height: 4),
                ...unsupported.map(
                  (u) => Text(
                    '• $u',
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
              ],
            ),
          ),

        // Clarification-required non-blocking action
        if (state.phase == MatchSearchPhase.clarificationRequired) ...[
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  onPressed: () {
                    ctrl.startNewSearch();
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    shape: const StadiumBorder(),
                  ),
                  child: const Text('Edit Prompt'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: () => _openFilters(state.requirements),
                  style: OutlinedButton.styleFrom(shape: const StadiumBorder()),
                  child: const Text('Choose Filters'),
                ),
              ),
            ],
          ),
        ],

        // Understood Requirements Chips (Required vs Preferred toggle)
        Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      'UNDERSTOOD REQUIREMENTS (TAP TO TOGGLE)',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.label().copyWith(
                        fontSize: 9.5,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  InkWell(
                    onTap: () => _openFilters(state.requirements),
                    child: const Text(
                      'Edit',
                      style: TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: chips.map((c) {
                  final isReq = c.level == RequirementLevel.required;
                  return InkWell(
                    onTap: c.id == 'count'
                        ? () => _openCustomCount(state.requestedCount)
                        : () => ctrl.toggleRequirementLevel(c.id),
                    borderRadius: BorderRadius.circular(999),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: isReq
                            ? AppColors.tintLavender
                            : AppColors.backgroundSecondary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: isReq ? AppColors.secondary : AppColors.border,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: isReq
                                  ? const Color(0xFF4A377D)
                                  : AppColors.textMuted,
                            ),
                          ),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              '${c.label} (${isReq ? 'Req' : 'Pref'})',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
        ),

        // LOADING SKELETON (AI03)
        if (state.isLoading) ...[
          Container(
            padding: const EdgeInsets.all(14),
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              children: [
                const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.2,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Finding suitable creators',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                        ),
                      ),
                      Text(
                        '${state.loadingStageLabel}...',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                TextButton(
                  onPressed: ctrl.cancelActiveSearch,
                  child: const Text('Cancel'),
                ),
              ],
            ),
          ),
          for (var i = 0; i < 2; i++) const _MatchSkeletonCard(),
        ] else if (state.phase == MatchSearchPhase.error) ...[
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              children: [
                const Icon(Icons.error_outline, size: 36, color: AppColors.error),
                const SizedBox(height: 8),
                const Text(
                  "Couldn't load matches",
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(
                  state.errorMessage ?? 'Please try again.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: ctrl.retryLastSearch,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    shape: const StadiumBorder(),
                  ),
                  child: const Text(
                    'Retry',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
          ),
        ] else if (state.phase == MatchSearchPhase.empty) ...[
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              children: [
                const Icon(
                  Icons.search_off_rounded,
                  size: 38,
                  color: AppColors.textMuted,
                ),
                const SizedBox(height: 8),
                const Text(
                  'No close matches found',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Try broadening your location, audience range, or budget.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.center,
                  children: [
                    ElevatedButton(
                      onPressed: () => ctrl.refineSearch('Remove location filter'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        shape: const StadiumBorder(),
                      ),
                      child: const Text('Broaden location'),
                    ),
                    OutlinedButton(
                      onPressed: () => _openFilters(state.requirements),
                      style: OutlinedButton.styleFrom(shape: const StadiumBorder()),
                      child: const Text('Edit filters'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ] else if (state.phase == MatchSearchPhase.success ||
            state.phase == MatchSearchPhase.partialResults) ...[
          // RESULTS HEADER + SORT
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Creator Matches (${state.primaryMatches.length})',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    Text(
                      state.cappedAtApiLimit
                          ? 'Ranked across loaded candidates (up to 50 profiles)'
                          : 'Ranked across ${state.loadedCards.length} loaded profile(s)',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              DropdownButton<MatchSortOption>(
                value: state.sortBy,
                underline: const SizedBox.shrink(),
                borderRadius: BorderRadius.circular(14),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
                items: MatchSortOption.values
                    .map(
                      (o) => DropdownMenuItem(
                        value: o,
                        child: Text(o.label),
                      ),
                    )
                    .toList(),
                onChanged: (v) {
                  if (v != null) ctrl.setSortOption(v);
                },
              ),
            ],
          ),
          const SizedBox(height: 8),

          if (state.primaryMatches.length < state.requestedCount)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.tintSun,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.primaryPressed),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Showing ${state.primaryMatches.length} of ${state.requestedCount} requested matches',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 12.5,
                    ),
                  ),
                  const SizedBox(height: 7),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ActionChip(
                        label: const Text('Broaden location'),
                        onPressed: () =>
                            ctrl.refineSearch('Remove location filter'),
                      ),
                      ActionChip(
                        label: const Text('Adjust filters'),
                        onPressed: () => _openFilters(state.requirements),
                      ),
                    ],
                  ),
                ],
              ),
            ),

          ...state.primaryMatches.map(
            (m) => _buildMatchCard(
              context,
              m,
              state,
              ctrl,
              shortlistState,
              shortlistNotifier,
            ),
          ),

          if (state.potentialMatches.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.fromLTRB(2, 8, 2, 8),
              child: Text(
                'Potential matches — details need confirmation',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textSecondary,
                ),
              ),
            ),
            ...state.potentialMatches.map(
              (m) => _buildMatchCard(
                context,
                m,
                state,
                ctrl,
                shortlistState,
                shortlistNotifier,
              ),
            ),
          ],

          // INLINE REFINEMENT COMPOSER (AI06)
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'REFINE YOUR SEARCH (CONTEXT PRESERVED)',
                  style: AppTypography.label().copyWith(
                    fontSize: 9.5,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 7),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final q in const [
                        'Only Instagram reels',
                        'Only verified',
                        'Increase budget to ₹20,000',
                        'Show only 3',
                        'Remove location filter',
                      ])
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ActionChip(
                            label: Text(
                              q,
                              style: const TextStyle(fontSize: 11.5),
                            ),
                            onPressed: () => ctrl.refineSearch(q),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _refineCtrl,
                        decoration: const InputDecoration(
                          border: InputBorder.none,
                          isDense: true,
                          hintText:
                              'e.g. Only show creators who also make Instagram reels...',
                          hintStyle: TextStyle(fontSize: 13),
                        ),
                        onSubmitted: (v) {
                          if (v.trim().isNotEmpty) {
                            ctrl.refineSearch(v.trim());
                            _refineCtrl.clear();
                          }
                        },
                      ),
                    ),
                    IconButton(
                      onPressed: () => _openVoice(isRefinement: true),
                      icon: const Icon(Icons.mic_none_rounded),
                      tooltip: 'Voice refine',
                    ),
                    IconButton(
                      onPressed: () {
                        final txt = _refineCtrl.text.trim();
                        if (txt.isEmpty) return;
                        ctrl.refineSearch(txt);
                        _refineCtrl.clear();
                      },
                      style: IconButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                      ),
                      icon: const Icon(Icons.arrow_forward_rounded),
                      tooltip: 'Apply refinement',
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildMatchCard(
    BuildContext context,
    CreatorMatch m,
    MatchmakingState state,
    MatchmakingController ctrl,
    BrandShortlistState shortlistState,
    BrandShortlistNotifier shortlistNotifier,
  ) {
    final targetId = m.userId.isNotEmpty ? m.userId : m.profileId;
    return MatchCreatorCard(
      match: m,
      isShortlisted: shortlistState.savedUserIds.contains(targetId),
      isCompareSelected: state.selectedCompareIds.contains(m.userId),
      isWhyExpanded: state.expandedWhyIds[m.userId] ?? false,
      onViewProfile: () => MatchmakingNavigationHelper.openCreatorProfile(
        context,
        profileIdOrUserId: targetId,
        match: m,
      ),
      onToggleShortlist: () async {
        final ok = await shortlistNotifier.toggleSavedCreator(m);
        if (!ok && context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Could not update shortlist on server.'),
            ),
          );
        }
      },
      onAddToList: () => MatchmakingNavigationHelper.showAddToCollectionSheet(
        context,
        ref,
        creatorUserId: targetId,
        creatorName: m.name,
      ),
      onToggleCompare: () => ctrl.toggleCompareSelection(m.userId),
      onToggleWhy: () => ctrl.toggleWhyExpanded(m.userId),
      onMessage: () => MatchmakingNavigationHelper.openCreatorChat(
        context,
        ref,
        userId: targetId,
        name: m.name,
        handle: m.handle,
        avatarUrl: m.avatarUrl,
        role: m.role,
        isVerified: m.isVerified,
      ),
    );
  }
}

class _HeaderActionIcon extends StatelessWidget {
  final IconData icon;
  final int badgeCount;
  final String tooltip;
  final VoidCallback onTap;

  const _HeaderActionIcon({
    required this.icon,
    this.badgeCount = 0,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        IconButton(
          onPressed: onTap,
          tooltip: tooltip,
          constraints: const BoxConstraints(minWidth: 42, minHeight: 42),
          style: IconButton.styleFrom(
            backgroundColor: AppColors.surface,
            side: const BorderSide(color: AppColors.border),
          ),
          icon: Icon(icon, size: 20, color: AppColors.textPrimary),
        ),
        if (badgeCount > 0)
          Positioned(
            right: 0,
            top: 0,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
              decoration: BoxDecoration(
                color: AppColors.primary,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: AppColors.textPrimary, width: 1),
              ),
              child: Text(
                '$badgeCount',
                style: const TextStyle(
                  fontSize: 9.5,
                  fontWeight: FontWeight.w900,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _HeroCard extends StatelessWidget {
  final bool isCompact;
  final VoidCallback onOpenFilters;

  const _HeroCard({
    required this.isCompact,
    required this.onOpenFilters,
  });

  @override
  Widget build(BuildContext context) {
    if (isCompact) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            colors: [Color(0xFFFFFDF7), Color(0xFFF3ECFE)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppColors.secondary),
        ),
        child: Row(
          children: [
            const Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '✦ ACTIVE MATCHMAKING',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF4A377D),
                    ),
                  ),
                  SizedBox(height: 2),
                  Text(
                    'Results shown inline below',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w900,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),
            OutlinedButton(
              onPressed: onOpenFilters,
              style: OutlinedButton.styleFrom(
                backgroundColor: AppColors.surface,
                foregroundColor: AppColors.textPrimary,
                side: const BorderSide(color: AppColors.border),
                minimumSize: const Size(0, 36),
                shape: const StadiumBorder(),
              ),
              child: const Text(
                'Filters',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFFFFFDF8), Color(0xFFF4EEFD), Color(0xFFFFF8DC)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.border),
        boxShadow: [
          BoxShadow(
            color: AppColors.secondary.withValues(alpha: 0.16),
            blurRadius: 20,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: AppColors.secondary),
            ),
            child: const Text(
              '✦ SMART CREATOR DISCOVERY',
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.7,
                color: Color(0xFF4A377D),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Find your perfect creators',
            style: AppTypography.headingLarge().copyWith(
              fontSize: 22,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Describe your campaign and discover creators who fit your goals.',
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 13,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _MatchSkeletonCard extends StatelessWidget {
  const _MatchSkeletonCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: const BoxDecoration(
                  color: AppColors.backgroundSecondary,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      height: 13,
                      width: 140,
                      decoration: BoxDecoration(
                        color: AppColors.backgroundSecondary,
                        borderRadius: BorderRadius.circular(6),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Container(
                      height: 10,
                      width: 90,
                      decoration: BoxDecoration(
                        color: AppColors.backgroundSecondary,
                        borderRadius: BorderRadius.circular(6),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            height: 42,
            width: double.infinity,
            decoration: BoxDecoration(
              color: AppColors.backgroundSecondary,
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ],
      ),
    );
  }
}
