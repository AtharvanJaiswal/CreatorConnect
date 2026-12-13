import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import 'j05_post_detail_screen.dart';
import 'j06_create_post_screen.dart';
import '../dialogs/dlg_73_convert_assignment_dialog.dart';

/// J02: Opportunities & Local Calls (SCR-039)
class J02OpportunitiesScreen extends ConsumerStatefulWidget {
  final String city;

  const J02OpportunitiesScreen({super.key, required this.city});

  @override
  ConsumerState<J02OpportunitiesScreen> createState() => _J02OpportunitiesScreenState();
}

class _J02OpportunitiesScreenState extends ConsumerState<J02OpportunitiesScreen> {
  String _rateFilter = 'All'; // 'All', 'Fixed', 'Day Rate'
  List<CommunityPostItem> _opportunities = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadOpportunities();
  }

  Future<void> _loadOpportunities() async {
    setState(() => _isLoading = true);
    try {
      final remoteDs = ref.read(communityRemoteDataSourceProvider);
      final list = await remoteDs.listPosts(
        city: widget.city,
        type: 'OPPORTUNITY',
        limit: 30,
      );
      if (mounted) {
        setState(() {
          _opportunities = list;
          _isLoading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('City Calls & Gigs', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
            Text('🇮🇳 ${widget.city} Hub · ${_opportunities.length} Active', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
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
                      city: widget.city,
                      initialType: CommunityPostType.opportunity,
                    ),
                  ),
                ).then((_) => _loadOpportunities());
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.textPrimary,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                elevation: 0,
              ),
              child: const Text('+ Post', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Filter Bar: All Calls, Fixed, Day Rate
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              color: AppColors.surface,
              child: Row(
                children: [
                  _buildChip('All', 'All Calls'),
                  const SizedBox(width: 8),
                  _buildChip('Fixed', 'Fixed Rate'),
                  const SizedBox(width: 8),
                  _buildChip('Day', 'Day Rate'),
                ],
              ),
            ),
            const Divider(height: 1),

            Expanded(
              child: _isLoading
                  ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
                  : _opportunities.isEmpty
                      ? Center(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Text('💼', style: TextStyle(fontSize: 38)),
                              const SizedBox(height: 10),
                              Text('No active gigs in ${widget.city}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                              const SizedBox(height: 4),
                              const Text('Be the first to post a creator casting call or project brief.', style: TextStyle(color: AppColors.textMuted, fontSize: 11)),
                            ],
                          ),
                        )
                      : RefreshIndicator(
                          onRefresh: _loadOpportunities,
                          child: ListView.builder(
                            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                            itemCount: _opportunities.length,
                            itemBuilder: (context, idx) {
                              final post = _opportunities[idx];
                              return _buildOpportunityCard(post);
                            },
                          ),
                        ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildChip(String key, String label) {
    final isSelected = _rateFilter == key;
    return ChoiceChip(
      label: Text(label),
      selected: isSelected,
      onSelected: (_) => setState(() => _rateFilter = key),
      selectedColor: AppColors.textPrimary,
      backgroundColor: AppColors.backgroundPrimary,
      labelStyle: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w800,
        color: isSelected ? Colors.white : AppColors.textPrimary,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: BorderSide(color: isSelected ? AppColors.textPrimary : AppColors.border),
      ),
      showCheckmark: false,
    );
  }

  Widget _buildOpportunityCard(CommunityPostItem post) {
    final budgetStr = post.linkedAssignment != null
        ? '₹${post.linkedAssignment!.budgetMax} Fixed'
        : '₹ Compensation on Application';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border, width: 1.5),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 8,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFFE8F8F0),
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(color: const Color(0xFF52C41A)),
                ),
                child: Text(
                  budgetStr,
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFF237804)),
                ),
              ),
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF9E6),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: const Text('ESCROW ✓', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w900, color: Color(0xFF8A6700))),
              ),
              const Spacer(),
              const Text('Open', style: TextStyle(fontSize: 10, color: AppColors.textMuted)),
            ],
          ),
          const SizedBox(height: 8),
          Text(post.title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5)),
          const SizedBox(height: 4),
          Text(
            post.body,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.4),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Text(
                'Posted by ${post.author.name}',
                style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
              ),
              const Spacer(),
              if (post.linkedAssignmentId == null) ...[
                OutlinedButton(
                  onPressed: () {
                    Dlg73ConvertAssignmentDialog.show(
                      context,
                      opportunityTitle: post.title,
                      onConfirmConvert: () {
                        Navigator.pushNamed(context, '/campaigns/create', arguments: {
                          'title': post.title,
                          'description': post.body,
                          'city': widget.city,
                        });
                      },
                    );
                  },
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: AppColors.border),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  ),
                  child: const Text('Convert', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 10.5, color: AppColors.textPrimary)),
                ),
                const SizedBox(width: 8),
              ],
              ElevatedButton(
                onPressed: () {
                  if (post.linkedAssignmentId != null) {
                    Navigator.pushNamed(context, '/campaigns/brief-detail', arguments: post.linkedAssignmentId);
                  } else {
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => J05PostDetailScreen(postId: post.id)),
                    );
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.textPrimary,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                ),
                child: const Text('Apply with Profile', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
