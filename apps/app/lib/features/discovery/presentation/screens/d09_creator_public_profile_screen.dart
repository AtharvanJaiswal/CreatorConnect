import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';
import '../bottom_sheets/d11_profile_more_options_sheet.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import 'd10_brand_public_profile_screen.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../chat/presentation/controllers/chat_controllers.dart';
import '../../../chat/presentation/bottom_sheets/dlg_send_message_request_sheet.dart';
import '../../../portfolio/presentation/screens/f06_portfolio_item_detail_screen.dart';
import '../../../portfolio/presentation/screens/f08_public_portfolio_showcase_screen.dart';

class D09CreatorPublicProfileScreen extends ConsumerWidget {
  final String profileId;
  final VoidCallback? onBack;

  const D09CreatorPublicProfileScreen({
    super.key,
    required this.profileId,
    this.onBack,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(publicProfileProvider(profileId));
    final remainingQuota = ref.watch(connectionQuotaProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: profileAsync.when(
        data: (profile) {
          if (profile.role.toUpperCase() == 'BRAND') {
            return D10BrandPublicProfileScreen(
              brandId: profileId,
              onBack: onBack,
            );
          }
          return _buildProfileBody(context, ref, profile, remainingQuota);
        },
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppColors.textPrimary),
        ),
        error: (err, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Error loading profile: $err'),
              ElevatedButton(
                onPressed: () => ref.refresh(publicProfileProvider(profileId)),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildProfileBody(
    BuildContext context,
    WidgetRef ref,
    PublicProfileModel profile,
    int remainingQuota,
  ) {
    return Column(
      children: [
        Expanded(
          child: CustomScrollView(
            slivers: [
              // Cover Banner with Back & More Options Buttons
              SliverAppBar(
                expandedHeight: 180,
                pinned: true,
                backgroundColor: AppColors.textPrimary,
                leading: CircleAvatar(
                  backgroundColor: Colors.black45,
                  child: IconButton(
                    icon: const Icon(
                      Icons.arrow_back_rounded,
                      color: Colors.white,
                    ),
                    onPressed: onBack ?? () => Navigator.pop(context),
                  ),
                ),
                actions: [
                  CircleAvatar(
                    backgroundColor: Colors.black45,
                    child: IconButton(
                      icon: const Icon(
                        Icons.more_horiz_rounded,
                        color: Colors.white,
                      ),
                      onPressed: () {
                        D11ProfileMoreOptionsSheet.show(
                          context,
                          userName: profile.name,
                          userHandle: profile.handle,
                          userId: profile.userId,
                          onUserBlocked: () {
                            ref
                                .read(moduleDDataSourceProvider)
                                .blockUser(profile.userId);
                            Navigator.pop(context);
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  'Blocked ${profile.name}. Removed from feed.',
                                ),
                              ),
                            );
                          },
                          onUserReported: (reason) {
                            ref
                                .read(moduleDDataSourceProvider)
                                .reportUser(
                                  profile.userId,
                                  reason,
                                  'Reported for $reason via profile options',
                                );
                          },
                        );
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                flexibleSpace: FlexibleSpaceBar(
                  background: _buildCoverBanner(profile.coverUrl),
                ),
              ),

              // Profile Overview: Overlapping 72px Avatar + Name + Badges
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Transform.translate(
                        offset: const Offset(0, -36),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Container(
                              width: 76,
                              height: 76,
                              decoration: BoxDecoration(
                                color: AppColors.surfacePure,
                                shape: BoxShape.circle,
                                border: Border.all(
                                  color: AppColors.backgroundPrimary,
                                  width: 4,
                                ),
                                image: safeDecorationImage(profile.avatarUrl),
                              ),
                              child:
                                  safeDecorationImage(profile.avatarUrl) == null
                                  ? Center(
                                      child: Text(
                                        profile.name.isNotEmpty
                                            ? profile.name[0]
                                            : 'U',
                                        style: const TextStyle(
                                          fontSize: 26,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                    )
                                  : null,
                            ),
                            const Spacer(),
                            if (profile.isVerified)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFE6F4EC),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: AppColors.success.withOpacity(0.5),
                                  ),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      Icons.check_circle_rounded,
                                      size: 14,
                                      color: AppColors.success,
                                    ),
                                    SizedBox(width: 4),
                                    Text(
                                      'Verified Creator ✓',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.success,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),

                      Transform.translate(
                        offset: const Offset(0, -20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              profile.name,
                              style: AppTypography.headingLarge().copyWith(
                                fontSize: 22,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${profile.handle} • ${profile.city}, ${profile.state}',
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 16),

                            // 4-Metric Strip
                            Container(
                              padding: const EdgeInsets.symmetric(
                                vertical: 14,
                                horizontal: 12,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.surface,
                                borderRadius: BorderRadius.circular(20),
                                border: Border.all(
                                  color: AppColors.border,
                                  width: 1.5,
                                ),
                              ),
                              child: Row(
                                children: [
                                  _metricItem(
                                    profile.followersCount,
                                    'FOLLOWERS',
                                  ),
                                  _verticalDivider(),
                                  _metricItem(
                                    profile.reviewCount > 0
                                        ? '${profile.rating} ⭐'
                                        : 'New',
                                    profile.reviewCount > 0
                                        ? '${profile.reviewCount} REVIEWS'
                                        : 'NO REVIEWS',
                                  ),
                                  _verticalDivider(),
                                  _metricItem(
                                    '${profile.collabsCompleted}',
                                    'COLLABS',
                                  ),
                                  _verticalDivider(),
                                  _metricItem(
                                    profile.ratePerDeliverable,
                                    'STARTING',
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 18),

                            // Escrow Protected Contact Safety Stamp (Master Audit §2.8)
                            Container(
                              margin: const EdgeInsets.only(bottom: 16),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFFE6F4EC),
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: const Color(0xFFB6E09B),
                                ),
                              ),
                              child: const Row(
                                children: [
                                  Icon(
                                    Icons.shield_outlined,
                                    size: 16,
                                    color: AppColors.success,
                                  ),
                                  SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      'Escrow Protected Contact · Payouts are locked in escrow until milestone deliverables are approved.',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: Color(0xFF1E6B47),
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),

                            // Bio
                            Text(
                              'About',
                              style: AppTypography.headingMedium().copyWith(
                                fontSize: 15,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              profile.bio,
                              style: AppTypography.bodyMedium().copyWith(
                                fontSize: 13,
                                height: 1.45,
                              ),
                            ),
                            const SizedBox(height: 16),

                            // Deliverable Tags Wrap
                            Text(
                              'Deliverables & Specialties',
                              style: AppTypography.headingMedium().copyWith(
                                fontSize: 15,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              children: profile.deliverableTags.map((tag) {
                                return Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AppColors.backgroundSecondary,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(color: AppColors.border),
                                  ),
                                  child: Text(
                                    tag,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                );
                              }).toList(),
                            ),
                            const SizedBox(height: 20),

                            // Connected Social Links Strip
                            Text(
                              'Connected Channels',
                              style: AppTypography.headingMedium().copyWith(
                                fontSize: 15,
                              ),
                            ),
                            const SizedBox(height: 8),
                            ...profile.socialLinks.map((social) {
                              return Container(
                                margin: const EdgeInsets.only(bottom: 8),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 10,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(
                                      Icons.camera_alt_outlined,
                                      size: 20,
                                      color: AppColors.textPrimary,
                                    ),
                                    const SizedBox(width: 10),
                                    Text(
                                      '@${social['handle']}',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 13,
                                      ),
                                    ),
                                    const Spacer(),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 3,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.backgroundSecondary,
                                        borderRadius: BorderRadius.circular(
                                          999,
                                        ),
                                      ),
                                      child: Text(
                                        '${social['followers']} followers',
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.textSecondary,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            }),
                            const SizedBox(height: 20),

                            // Horizontal Portfolio Carousel & Showcase
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('Portfolio Showcase', style: AppTypography.headingMedium().copyWith(fontSize: 15)),
                                if (profile.portfolioItems.isNotEmpty)
                                  TextButton(
                                    onPressed: () {
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) => F08PublicPortfolioShowcaseScreen(
                                            creatorIdOrUserId: profile.userId.isNotEmpty ? profile.userId : profile.id,
                                            creatorName: profile.name,
                                            creatorAvatarUrl: profile.avatarUrl,
                                            creatorRole: profile.role,
                                            isVerified: profile.isVerified,
                                          ),
                                        ),
                                      );
                                    },
                                    child: Text(
                                      'View All (${profile.portfolioItems.length}) →',
                                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF1A73E8)),
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            if (profile.portfolioItems.isEmpty)
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(color: AppColors.border, width: 1.2),
                                ),
                                child: const Center(
                                  child: Text(
                                    'No public showcase items published yet.',
                                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                  ),
                                ),
                              )
                            else
                              SizedBox(
                                height: 140,
                                child: ListView.separated(
                                  scrollDirection: Axis.horizontal,
                                  itemCount: profile.portfolioItems.length,
                                  separatorBuilder: (_, __) => const SizedBox(width: 10),
                                  itemBuilder: (context, idx) {
                                    final item = profile.portfolioItems[idx];
                                    final itemId = item['id']?.toString() ?? '';
                                    final itemTitle = item['title']?.toString() ?? 'Project';
                                    final views = item['views']?.toString() ?? '';
                                    final duration = item['duration']?.toString() ?? '';
                                    final clientTag = item['clientAttribution']?.toString() ?? '';

                                    String mediaUrl = item['mediaUrl']?.toString() ?? '';
                                    if (mediaUrl.isEmpty && item['media'] is List && (item['media'] as List).isNotEmpty) {
                                      final firstMedia = (item['media'] as List).first;
                                      if (firstMedia is Map && firstMedia['mediaAsset'] is Map) {
                                        final asset = firstMedia['mediaAsset'] as Map;
                                        mediaUrl = asset['thumbnailUrl']?.toString() ??
                                            asset['previewUrl']?.toString() ??
                                            asset['url']?.toString() ??
                                            '';
                                      }
                                    }

                                    return GestureDetector(
                                      onTap: () {
                                        if (itemId.isNotEmpty) {
                                          Navigator.push(
                                            context,
                                            MaterialPageRoute(
                                              builder: (_) => F06PortfolioItemDetailScreen(
                                                itemId: itemId,
                                                isOwner: false,
                                              ),
                                            ),
                                          );
                                        }
                                      },
                                      child: ClipRRect(
                                        borderRadius: BorderRadius.circular(16),
                                        child: Stack(
                                          children: [
                                            SafeImage(
                                              url: mediaUrl,
                                              width: 140,
                                              height: 140,
                                              fit: BoxFit.cover,
                                              errorWidget: Container(
                                                width: 140,
                                                height: 140,
                                                color: AppColors.backgroundSecondary,
                                                child: Center(
                                                  child: Column(
                                                    mainAxisAlignment: MainAxisAlignment.center,
                                                    children: [
                                                      const Icon(Icons.folder_open_rounded, color: AppColors.textMuted, size: 32),
                                                      const SizedBox(height: 4),
                                                      Padding(
                                                        padding: const EdgeInsets.symmetric(horizontal: 8),
                                                        child: Text(
                                                          itemTitle,
                                                          maxLines: 1,
                                                          overflow: TextOverflow.ellipsis,
                                                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700),
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                              ),
                                            ),
                                            Positioned.fill(
                                              child: Center(
                                                child: Container(
                                                  padding: const EdgeInsets.all(8),
                                                  decoration: BoxDecoration(
                                                    color: Colors.black.withOpacity(0.45),
                                                    shape: BoxShape.circle,
                                                  ),
                                                  child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 24),
                                                ),
                                              ),
                                            ),
                                            if (clientTag.isNotEmpty)
                                              Positioned(
                                                top: 6,
                                                left: 6,
                                                child: Container(
                                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                                  decoration: BoxDecoration(
                                                    color: Colors.black.withOpacity(0.65),
                                                    borderRadius: BorderRadius.circular(6),
                                                  ),
                                                  child: Text(
                                                    clientTag,
                                                    style: const TextStyle(color: Colors.white, fontSize: 8.5, fontWeight: FontWeight.w700),
                                                  ),
                                                ),
                                              ),
                                            if (views.isNotEmpty || duration.isNotEmpty)
                                              Positioned(
                                                bottom: 6,
                                                left: 6,
                                                child: Container(
                                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                                  decoration: BoxDecoration(
                                                    color: Colors.black.withOpacity(0.6),
                                                    borderRadius: BorderRadius.circular(6),
                                                  ),
                                                  child: Text(
                                                    [if (views.isNotEmpty) '👁 $views', if (duration.isNotEmpty) duration].join(' · '),
                                                    style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w700),
                                                  ),
                                                ),
                                              ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                            const SizedBox(height: 24),

                            // Verified Client Review Snippet
                            if (profile.latestReview != null) ...[
                              Text(
                                'Verified Client Review',
                                style: AppTypography.headingMedium().copyWith(
                                  fontSize: 15,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Container(
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(
                                    color: AppColors.border,
                                    width: 1.5,
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          profile.latestReview!['brandName']
                                                  as String? ??
                                              'Client',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w800,
                                            fontSize: 13,
                                          ),
                                        ),
                                        const Row(
                                          children: [
                                            Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Color(0xFFFFB800),
                                            ),
                                            Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Color(0xFFFFB800),
                                            ),
                                            Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Color(0xFFFFB800),
                                            ),
                                            Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Color(0xFFFFB800),
                                            ),
                                            Icon(
                                              Icons.star_rounded,
                                              size: 14,
                                              color: Color(0xFFFFB800),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      '"${profile.latestReview!['comment']}"',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.textSecondary,
                                        fontStyle: FontStyle.italic,
                                        height: 1.4,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                            const SizedBox(height: 32),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),

        // Sticky Bottom Action Bar with Message Outline and Connect Yellow
        Builder(
          builder: (context) {
            final authUserId =
                Supabase.instance.client.auth.currentUser?.id ?? '';
            final isOwnProfile =
                profileId == 'self' ||
                (authUserId.isNotEmpty &&
                    (profile.userId == authUserId || profile.id == authUserId));

            return Container(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(
                  top: BorderSide(color: AppColors.border, width: 1),
                ),
              ),
              child: Row(
                children: [
                  if (isOwnProfile)
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: () =>
                            Navigator.pushNamed(context, '/profile/completion'),
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        label: const Text(
                          'Edit Profile',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                      ),
                    )
                  else ...[
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => _handleMessage(context, ref, profile),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.textPrimary,
                          side: const BorderSide(
                            color: AppColors.textPrimary,
                            width: 1.5,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                        child: const Text(
                          'Message',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 13.5,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () => _handleConnect(
                          context,
                          ref,
                          profile,
                          remainingQuota,
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                        child: const Text(
                          'Connect',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 13.5,
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            );
          },
        ),
      ],
    );
  }

  void _handleMessage(
    BuildContext context,
    WidgetRef ref,
    PublicProfileModel profile,
  ) async {
    final targetUserId = profile.userId.isNotEmpty
        ? profile.userId
        : profile.id;
    final currentUserId =
        await AuthLocalDataSource().getCurrentUserId() ??
        Supabase.instance.client.auth.currentUser?.id ??
        '';

    if (currentUserId.isNotEmpty &&
        (targetUserId == currentUserId || profile.id == currentUserId)) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Self-messaging is strictly prohibited.'),
          ),
        );
      }
      return;
    }

    try {
      final chatRepo = ref.read(chatRepositoryProvider);
      final conv = await chatRepo.createOrGetDirectConversation(targetUserId);
      if (context.mounted) {
        Navigator.pushNamed(context, '/chat', arguments: conv.id);
      }
    } catch (_) {
      // If direct conversation is not permitted without intro request or unconsented, open request composer
      if (context.mounted) {
        DlgSendMessageRequestSheet.show(
          context,
          recipientId: targetUserId,
          recipientName: profile.name,
          recipientHandle: profile.handle,
          recipientAvatar: profile.avatarUrl,
          recipientRole: profile.role,
          isVerified: profile.isVerified,
        );
      }
    }
  }

  void _handleConnect(
    BuildContext context,
    WidgetRef ref,
    PublicProfileModel profile,
    int remainingQuota,
  ) async {
    if (remainingQuota <= 0) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }

    final success = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnection(profile.userId);
    if (success && context.mounted) {
      D16ConnectSentOverlay.show(
        context,
        handle: profile.handle,
        onUndo: () {
          ref.read(connectionQuotaProvider.notifier).resetQuotaForTesting();
        },
      );
    }
  }

  Widget _metricItem(String value, String label) {
    return Expanded(
      child: Column(
        children: [
          Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: const TextStyle(
              fontSize: 8.5,
              fontWeight: FontWeight.w700,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCoverBanner(String coverUrl) {
    if (coverUrl.trim().isEmpty) {
      return Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            colors: [Color(0xFF2D2D2D), Color(0xFF1E1E1E)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: const Center(
          child: Icon(Icons.image_outlined, color: Colors.white24, size: 48),
        ),
      );
    }
    return SafeImage(
      url: coverUrl,
      fit: BoxFit.cover,
      errorWidget: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            colors: [Color(0xFF2D2D2D), Color(0xFF1E1E1E)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: const Center(
          child: Icon(Icons.image_outlined, color: Colors.white24, size: 48),
        ),
      ),
    );
  }

  Widget _verticalDivider() {
    return Container(width: 1, height: 24, color: AppColors.border);
  }
}
