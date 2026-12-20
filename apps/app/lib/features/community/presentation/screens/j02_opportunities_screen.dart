import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_73_convert_assignment_dialog.dart';
import '../widgets/community_feed_cards.dart';
import 'j05_post_detail_screen.dart';
import 'j06_create_post_screen.dart';

/// J02: Opportunities & Local Calls (SCR-039)
class J02OpportunitiesScreen extends ConsumerStatefulWidget {
  final String city;
  final ManagedCommunity? community;

  const J02OpportunitiesScreen({
    super.key,
    required this.city,
    this.community,
  });

  @override
  ConsumerState<J02OpportunitiesScreen> createState() =>
      _J02OpportunitiesScreenState();
}

class _J02OpportunitiesScreenState
    extends ConsumerState<J02OpportunitiesScreen> {
  String _filter = 'All'; // 'All', 'Linked', 'Calls'
  List<CommunityPostItem> _opportunities = [];
  String? _nextCursor;
  bool _hasMore = false;
  bool _isLoading = true;
  bool _isLoadingMore = false;
  String? _errorMessage;
  int _loadEpoch = 0;

  @override
  void initState() {
    super.initState();
    _loadOpportunities();
  }

  ManagedCommunity? get _effectiveCommunity =>
      widget.community ?? ref.read(activeCommunityProvider);

  Future<void> _loadOpportunities() async {
    final epoch = ++_loadEpoch;
    setState(() {
      _isLoading = true;
      _errorMessage = null;
      _nextCursor = null;
      _hasMore = false;
    });
    try {
      final remoteDs = ref.read(communityRemoteDataSourceProvider);
      final comm = _effectiveCommunity;
      final page = await remoteDs.listPostsPage(
        communityId: comm?.id,
        city: comm == null ? widget.city : null,
        type: 'OPPORTUNITY',
        limit: 20,
      );
      if (mounted && epoch == _loadEpoch) {
        setState(() {
          _opportunities = page.items;
          _nextCursor = page.nextCursor;
          _hasMore = page.hasMore;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted && epoch == _loadEpoch) {
        setState(() {
          _isLoading = false;
          _errorMessage = communityFriendlyError(
            e,
            fallback: 'Could not load opportunities right now.',
          );
        });
      }
    }
  }

  Future<void> _loadMore() async {
    if (_isLoadingMore || !_hasMore || _nextCursor == null) return;
    final epoch = _loadEpoch;
    setState(() => _isLoadingMore = true);
    try {
      final remoteDs = ref.read(communityRemoteDataSourceProvider);
      final comm = _effectiveCommunity;
      final page = await remoteDs.listPostsPage(
        communityId: comm?.id,
        city: comm == null ? widget.city : null,
        type: 'OPPORTUNITY',
        cursor: _nextCursor,
        limit: 20,
      );
      if (mounted && epoch == _loadEpoch) {
        final existing = _opportunities.map((e) => e.id).toSet();
        setState(() {
          _opportunities = [
            ..._opportunities,
            ...page.items.where((p) => !existing.contains(p.id)),
          ];
          _nextCursor = page.nextCursor;
          _hasMore = page.hasMore;
          _isLoadingMore = false;
        });
      }
    } catch (e) {
      if (mounted && epoch == _loadEpoch) {
        setState(() => _isLoadingMore = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              communityFriendlyError(
                e,
                fallback: 'Could not load more opportunities.',
              ),
            ),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  Future<void> _toggleApplaud(String postId) async {
    final idx = _opportunities.indexWhere((p) => p.id == postId);
    if (idx == -1) return;
    final original = _opportunities[idx];
    setState(() {
      _opportunities[idx] = original.copyWith(
        hasApplauded: !original.hasApplauded,
        applaudsCount: original.hasApplauded
            ? (original.applaudsCount > 0 ? original.applaudsCount - 1 : 0)
            : original.applaudsCount + 1,
      );
    });
    try {
      final res =
          await ref.read(communityRemoteDataSourceProvider).applaudPost(postId);
      if (mounted) {
        final curIdx = _opportunities.indexWhere((p) => p.id == postId);
        if (curIdx != -1) {
          setState(() {
            _opportunities[curIdx] = _opportunities[curIdx].copyWith(
              hasApplauded: res.applauded,
              applaudsCount: res.applaudsCount,
            );
          });
        }
      }
    } catch (e) {
      if (mounted) {
        final curIdx = _opportunities.indexWhere((p) => p.id == postId);
        if (curIdx != -1) {
          setState(() => _opportunities[curIdx] = original);
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              communityFriendlyError(e, fallback: 'Could not update applause.'),
            ),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _opportunities.where((post) {
      if (_filter == 'Linked') return post.linkedAssignment != null;
      if (_filter == 'Calls') return post.linkedAssignment == null;
      return true;
    }).toList();

    final comm = _effectiveCommunity;
    final currentUserId = ref.watch(currentCommunityUserIdProvider);
    final canCreateBrandBrief = ref
            .watch(moduleGRoleContextProvider)
            .valueOrNull
            ?.canCreateBrandAssignment ??
        false;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text.rich(
              TextSpan(
                style: AppTypography.headingMedium().copyWith(
                  fontSize: 19,
                  fontWeight: FontWeight.w900,
                  color: AppColors.textPrimary,
                ),
                children: [
                  const TextSpan(text: 'City '),
                  TextSpan(
                    text: 'calls & gigs',
                    style: AppTypography.editorialWord(
                      fontSize: 22,
                      color: AppColors.accentGold,
                    ),
                  ),
                ],
              ),
            ),
            Text(
              '🇮🇳 ${comm?.name ?? '${widget.city} Hub'} · ${visible.length} Loaded',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11.5,
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: ElevatedButton(
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => J06CreatePostScreen(
                      city: comm?.city ?? widget.city,
                      community: comm,
                      initialType: CommunityPostType.opportunity,
                    ),
                  ),
                ).then((_) => _loadOpportunities());
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.textPrimary,
                foregroundColor: Colors.white,
                minimumSize: const Size(0, 38),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
                elevation: 0,
              ),
              child: const Text(
                '+ Post',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              color: AppColors.surface,
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _buildFilterChip('All', 'All Calls'),
                    const SizedBox(width: 8),
                    _buildFilterChip('Linked', 'Linked Briefs'),
                    const SizedBox(width: 8),
                    _buildFilterChip('Calls', 'Open Calls'),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: AppColors.border),
            Expanded(
              child: _isLoading
                  ? ListView(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
                      children: const [CommunityFeedSkeleton(itemCount: 3)],
                    )
                  : _errorMessage != null
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Container(
                          padding: const EdgeInsets.all(22),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.wifi_off_rounded,
                                size: 34,
                                color: AppColors.textMuted,
                              ),
                              const SizedBox(height: 10),
                              Text(
                                _errorMessage!,
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                              const SizedBox(height: 12),
                              OutlinedButton.icon(
                                onPressed: _loadOpportunities,
                                icon: const Icon(Icons.refresh_rounded, size: 18),
                                label: const Text('Retry'),
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(0, 48),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : visible.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Text('💼', style: TextStyle(fontSize: 40)),
                            const SizedBox(height: 10),
                            Text(
                              'No opportunities in ${comm?.name ?? widget.city} yet',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'Post a paid gig or collaboration call for creators.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 13,
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  : RefreshIndicator(
                      color: AppColors.textPrimary,
                      backgroundColor: AppColors.primary,
                      onRefresh: _loadOpportunities,
                      child: ListView.builder(
                        padding: const EdgeInsets.fromLTRB(16, 14, 16, 24),
                        itemCount: visible.length + (_hasMore ? 1 : 0),
                        itemBuilder: (context, index) {
                          if (index == visible.length) {
                            return Padding(
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              child: Center(
                                child: _isLoadingMore
                                    ? const CircularProgressIndicator(
                                        color: AppColors.primary,
                                      )
                                    : OutlinedButton(
                                        onPressed: _loadMore,
                                        style: OutlinedButton.styleFrom(
                                          minimumSize: const Size(0, 48),
                                        ),
                                        child: const Text(
                                          'Load More Opportunities',
                                        ),
                                      ),
                              ),
                            );
                          }
                          final post = visible[index];
                          final isAuthor =
                              currentUserId != null &&
                              currentUserId == post.authorId;

                          return CommunityAnimatedCard(
                            key: ValueKey('opp-${post.id}'),
                            index: index,
                            child: CommunityPostFeedCard(
                              post: post,
                              showCreateBriefAction:
                                  isAuthor && canCreateBrandBrief,
                              onOpenDetail: () {
                                Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => J05PostDetailScreen(
                                      postId: post.id,
                                      initialPost: post,
                                    ),
                                  ),
                                );
                              },
                              onToggleApplaud: () => _toggleApplaud(post.id),
                              onShare: () async {
                                await Clipboard.setData(
                                  ClipboardData(text: post.effectiveShareUrl),
                                );
                                if (context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text(
                                        'Opportunity link copied to clipboard.',
                                      ),
                                      behavior: SnackBarBehavior.floating,
                                    ),
                                  );
                                }
                              },
                              onAuthorTap: () {
                                if (post.author.id.isNotEmpty) {
                                  Navigator.pushNamed(
                                    context,
                                    '/profile/detail',
                                    arguments: {
                                      'id': post.author.id,
                                      'role': post.author.role,
                                    },
                                  );
                                }
                              },
                              onOpenOpportunity: post.linkedAssignmentId != null
                                  ? () {
                                      Navigator.pushNamed(
                                        context,
                                        '/campaigns/brief-detail',
                                        arguments: post.linkedAssignmentId,
                                      );
                                    }
                                  : null,
                              onCreateBrief: () {
                                Dlg73ConvertAssignmentDialog.show(
                                  context,
                                  opportunityTitle: post.title,
                                  onConfirmConvert: () {
                                    Navigator.pushNamed(
                                      context,
                                      '/campaigns/create',
                                      arguments: {
                                        'title': post.title,
                                        'description': post.body,
                                        'city': post.city,
                                      },
                                    );
                                  },
                                );
                              },
                            ),
                          );
                        },
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterChip(String key, String label) {
    final isSelected = _filter == key;
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: () => setState(() => _filter = key),
        borderRadius: BorderRadius.circular(999),
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          decoration: BoxDecoration(
            color: isSelected
                ? AppColors.textPrimary
                : AppColors.backgroundPrimary,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: isSelected ? AppColors.textPrimary : AppColors.border,
              width: 1.4,
            ),
          ),
          child: Center(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: isSelected ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
