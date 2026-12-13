import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_71_hub_limit_dialog.dart';
import '../dialogs/dlg_75_guidelines_sheet.dart';
import 'j02_opportunities_screen.dart';
import 'j03_events_screen.dart';
import 'j04_member_directory_screen.dart';
import 'j05_post_detail_screen.dart';
import 'j06_create_post_screen.dart';
import 'j08_hubs_screen.dart';
import 'j09_rules_screen.dart';

/// J01: City Community Home (SCR-038)
class J01CommunityHomeScreen extends ConsumerStatefulWidget {
  const J01CommunityHomeScreen({super.key});

  @override
  ConsumerState<J01CommunityHomeScreen> createState() => _J01CommunityHomeScreenState();
}

class _J01CommunityHomeScreenState extends ConsumerState<J01CommunityHomeScreen> {
  static const List<String> _popularCities = ['Noida', 'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad'];

  void _showCityPicker() {
    final currentCity = ref.read(currentHubCityProvider);
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        decoration: const BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 38,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            const Text('Switch City Hub', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            const SizedBox(height: 12),
            for (final city in _popularCities) ...[
              ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                leading: const Text('🇮🇳', style: TextStyle(fontSize: 20)),
                title: Text('$city Hub', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                trailing: currentCity.toLowerCase() == city.toLowerCase()
                    ? const Icon(Icons.check_circle_rounded, color: AppColors.textPrimary, size: 18)
                    : null,
                onTap: () {
                  ref.read(currentHubCityProvider.notifier).state = city;
                  Navigator.pop(ctx);
                },
              ),
            ],
            const Divider(),
            ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 8),
              leading: const Icon(Icons.hub_outlined, color: AppColors.textPrimary),
              title: const Text('Manage Followed Hubs', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () {
                Navigator.pop(ctx);
                Navigator.push(context, MaterialPageRoute(builder: (_) => const J08HubsScreen()));
              },
            ),
          ],
        ),
      ),
    );
  }

  void _openCreatePost() async {
    final currentCity = ref.read(currentHubCityProvider);
    final agreed = await Dlg75GuidelinesSheet.show(context, city: currentCity);
    if (agreed == true && mounted) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => J06CreatePostScreen(city: currentCity),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final currentCity = ref.watch(currentHubCityProvider);
    final feedAsync = ref.watch(communityFeedProvider);
    final followedHubs = ref.watch(followedHubsProvider).value ?? [];
    final isFollowing = followedHubs.any((h) => h.toLowerCase() == currentCity.toLowerCase());

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await ref.read(communityFeedProvider.notifier).fetchFeed();
          },
          child: CustomScrollView(
            slivers: [
              // Header: City Selector Pill, Follow Action & Navigation Buttons
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  child: Row(
                    children: [
                      // City Hub Dropdown Pill
                      GestureDetector(
                        onTap: _showCityPicker,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.border, width: 1.5),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.04),
                                blurRadius: 6,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text('🇮🇳', style: TextStyle(fontSize: 16)),
                              const SizedBox(width: 6),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    '$currentCity Hub',
                                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
                                  ),
                                  const Text(
                                    'Active Feed',
                                    style: TextStyle(fontSize: 9, color: AppColors.textMuted),
                                  ),
                                ],
                              ),
                              const SizedBox(width: 4),
                              const Icon(Icons.arrow_drop_down_rounded, size: 18, color: AppColors.textMuted),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),

                      // Follow / Following Hub Action Pill
                      GestureDetector(
                        onTap: () async {
                          if (isFollowing) {
                            final unfollowed = await ref.read(followedHubsProvider.notifier).unfollow(currentCity);
                            if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(unfollowed ? 'Unfollowed $currentCity Hub' : 'Failed to unfollow hub'),
                                  duration: const Duration(seconds: 2),
                                ),
                              );
                            }
                          } else {
                            if (followedHubs.length >= 5) {
                              Dlg71HubLimitDialog.show(
                                context,
                                followedHubs: followedHubs,
                                onUnfollow: (hub) => ref.read(followedHubsProvider.notifier).unfollow(hub),
                              );
                              return;
                            }
                            final followed = await ref.read(followedHubsProvider.notifier).follow(currentCity);
                            if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(followed ? 'Now following $currentCity Hub' : 'Failed to follow hub'),
                                  duration: const Duration(seconds: 2),
                                ),
                              );
                            }
                          }
                        },
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: isFollowing ? const Color(0xFFE8F8F0) : AppColors.surface,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: isFollowing ? const Color(0xFF52C41A) : AppColors.border,
                              width: 1.2,
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                isFollowing ? Icons.check_circle_rounded : Icons.add_circle_outline_rounded,
                                size: 13,
                                color: isFollowing ? const Color(0xFF237804) : AppColors.textPrimary,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                isFollowing ? 'Following' : 'Follow',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w800,
                                  color: isFollowing ? const Color(0xFF237804) : AppColors.textPrimary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const Spacer(),

                      // Hub Rules & About Button (J09)
                      IconButton(
                        icon: const Icon(Icons.info_outline_rounded, color: AppColors.textPrimary, size: 20),
                        tooltip: 'Hub Rules & Governance',
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                        onPressed: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => J09HubRulesScreen(city: currentCity)),
                          );
                        },
                      ),

                      // Member Directory Button (J04)
                      IconButton(
                        icon: const Icon(Icons.people_outline_rounded, color: AppColors.textPrimary, size: 21),
                        tooltip: 'Member Directory',
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                        onPressed: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => J04MemberDirectoryScreen(city: currentCity)),
                          );
                        },
                      ),

                      // Hubs Screen (J08)
                      IconButton(
                        icon: const Icon(Icons.tune_rounded, color: AppColors.textPrimary, size: 19),
                        tooltip: 'My City Hubs',
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                        onPressed: () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => const J08HubsScreen()),
                          );
                        },
                      ),
                      const SizedBox(width: 4),

                      // Create Post Button
                      ElevatedButton(
                        onPressed: _openCreatePost,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                        ),
                        child: const Text('+ Post', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11.5)),
                      ),
                    ],
                  ),
                ),
              ),

              // Filter Chips: All Feed, Discussions, Opportunities, Events
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: SizedBox(
                    height: 36,
                    child: ListView(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      scrollDirection: Axis.horizontal,
                      children: [
                        _buildFilterChip(null, 'All Feed'),
                        _buildFilterChip(CommunityPostType.discussion, '💬 Discussions'),
                        _buildFilterChip(CommunityPostType.opportunity, '💼 Opportunities'),
                        _buildFilterChip(CommunityPostType.event, '🎉 Events'),
                        _buildFilterChip(CommunityPostType.question, '❓ Questions'),
                      ],
                    ),
                  ),
                ),
              ),

              // Sub-navigation banner for Opportunities & Events
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  child: Row(
                    children: [
                      Expanded(
                        child: InkWell(
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => J02OpportunitiesScreen(city: currentCity)),
                            );
                          },
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF0FDF4),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFF86EFAC)),
                            ),
                            child: const Row(
                              children: [
                                Text('💼 ', style: TextStyle(fontSize: 14)),
                                Expanded(
                                  child: Text(
                                    'Gigs & Calls',
                                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF166534)),
                                  ),
                                ),
                                Icon(Icons.arrow_forward_ios_rounded, size: 10, color: Color(0xFF166534)),
                              ],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: InkWell(
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => J03EventsScreen(city: currentCity)),
                            );
                          },
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFEFF6FF),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: const Color(0xFF93C5FD)),
                            ),
                            child: const Row(
                              children: [
                                Text('🎉 ', style: TextStyle(fontSize: 14)),
                                Expanded(
                                  child: Text(
                                    'City Meetups',
                                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF1E40AF)),
                                  ),
                                ),
                                Icon(Icons.arrow_forward_ios_rounded, size: 10, color: Color(0xFF1E40AF)),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Posts Feed
              feedAsync.when(
                data: (posts) {
                  if (posts.isEmpty) {
                    return SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.all(40),
                        child: Center(
                          child: Column(
                            children: [
                              const Text('🏙️', style: TextStyle(fontSize: 44)),
                              const SizedBox(height: 12),
                              Text('No posts in $currentCity Hub yet', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)),
                              const SizedBox(height: 6),
                              const Text('Be the first to start a conversation or share a local opportunity.', style: TextStyle(color: AppColors.textMuted, fontSize: 12), textAlign: TextAlign.center),
                              const SizedBox(height: 16),
                              ElevatedButton(
                                onPressed: _openCreatePost,
                                style: ElevatedButton.styleFrom(backgroundColor: AppColors.primary, foregroundColor: AppColors.textPrimary),
                                child: const Text('Create First Post', style: TextStyle(fontWeight: FontWeight.w900)),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }

                  return SliverPadding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                    sliver: SliverList(
                      delegate: SliverChildBuilderDelegate(
                        (context, index) {
                          final post = posts[index];
                          return _buildPostCard(post);
                        },
                        childCount: posts.length,
                      ),
                    ),
                  );
                },
                loading: () => const SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.all(50),
                    child: Center(child: CircularProgressIndicator(color: AppColors.primary)),
                  ),
                ),
                error: (e, _) => SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.all(40),
                    child: Center(child: Text('Error loading feed: $e')),
                  ),
                ),
              ),

              const SliverToBoxAdapter(child: SizedBox(height: 80)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFilterChip(CommunityPostType? type, String label) {
    final isSelected = ref.watch(communityFeedFilterProvider) == type;
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: ChoiceChip(
        label: Text(label),
        selected: isSelected,
        onSelected: (_) {
          ref.read(communityFeedFilterProvider.notifier).state = type;
        },
        selectedColor: AppColors.textPrimary,
        backgroundColor: AppColors.surface,
        labelStyle: TextStyle(
          color: isSelected ? Colors.white : AppColors.textPrimary,
          fontWeight: FontWeight.w700,
          fontSize: 11.5,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(999),
          side: BorderSide(color: isSelected ? AppColors.textPrimary : AppColors.border, width: 1.2),
        ),
        showCheckmark: false,
      ),
    );
  }

  Widget _buildPostCard(CommunityPostItem post) {
    final isPinned = post.isPinned;
    final isOpportunity = post.type == CommunityPostType.opportunity;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: isPinned ? const Color(0xFFFFFDF5) : AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: isPinned ? const Color(0xFFFFD54F) : AppColors.border,
          width: isPinned ? 1.5 : 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 8,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      padding: const EdgeInsets.all(14),
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => J05PostDetailScreen(postId: post.id),
            ),
          );
        },
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Pinned Banner
            if (isPinned) ...[
              Row(
                children: [
                  const Text('📌 ', style: TextStyle(fontSize: 12)),
                  const Text(
                    'OFFICIAL ANNOUNCEMENT',
                    style: TextStyle(
                      fontSize: 9.5,
                      fontWeight: FontWeight.w900,
                      color: Color(0xFF8A6700),
                      letterSpacing: 0.5,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    '${post.createdAt.hour}h ago',
                    style: const TextStyle(fontSize: 9.5, color: AppColors.textMuted),
                  ),
                ],
              ),
              const SizedBox(height: 6),
            ] else ...[
              // Author row
              Row(
                children: [
                  CircleAvatar(
                    radius: 17,
                    backgroundColor: AppColors.primary,
                    backgroundImage: post.author.avatarUrl != null && post.author.avatarUrl!.isNotEmpty
                        ? NetworkImage(post.author.avatarUrl!)
                        : null,
                    child: post.author.avatarUrl == null || post.author.avatarUrl!.isEmpty
                        ? Text(
                            post.author.initials,
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 10, color: AppColors.textPrimary),
                          )
                        : null,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                post.author.name,
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            if (post.author.isVerified) ...[
                              const SizedBox(width: 4),
                              const Icon(Icons.verified_rounded, size: 13, color: AppColors.success),
                            ],
                          ],
                        ),
                        Text(
                          '${post.author.role ?? 'Creator'} · ${post.city}',
                          style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundPrimary,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      post.type.displayName,
                      style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
            ],

            // Title
            Text(
              post.title,
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, height: 1.3),
            ),
            const SizedBox(height: 4),

            // Body snippet
            Text(
              post.body,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11.5, color: AppColors.textSecondary, height: 1.4),
            ),

            // Opportunity Badge Row
            if (isOpportunity && post.linkedAssignment != null) ...[
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDF4),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFF86EFAC)),
                ),
                child: Row(
                  children: [
                    Text(
                      '₹${post.linkedAssignment!.budgetMax} Fixed',
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFF166534)),
                    ),
                    const SizedBox(width: 8),
                    const Text('•', style: TextStyle(color: Color(0xFF86EFAC))),
                    const SizedBox(width: 8),
                    const Text(
                      '✓ Escrow Funded',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: AppColors.success),
                    ),
                  ],
                ),
              ),
            ],

            // Tags
            if (post.tags.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: post.tags.map((t) {
                  final display = t.startsWith('#') ? t : '#$t';
                  return Text(
                    display,
                    style: const TextStyle(fontSize: 10, color: AppColors.textMuted, fontWeight: FontWeight.w600),
                  );
                }).toList(),
              ),
            ],

            const SizedBox(height: 10),
            const Divider(height: 1),
            const SizedBox(height: 8),

            // Bottom Actions: Applause & Comments count
            Row(
              children: [
                GestureDetector(
                  onTap: () {
                    ref.read(communityFeedProvider.notifier).toggleApplaud(post.id);
                  },
                  child: Row(
                    children: [
                      Icon(
                        post.hasApplauded ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                        size: 16,
                        color: post.hasApplauded ? AppColors.error : AppColors.textMuted,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        '${post.applaudsCount}',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: post.hasApplauded ? AppColors.error : AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Row(
                  children: [
                    const Icon(Icons.mode_comment_outlined, size: 15, color: AppColors.textMuted),
                    const SizedBox(width: 4),
                    Text(
                      '${post.commentsCount} replies',
                      style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
                const Spacer(),
                const Text('Share ↗', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
