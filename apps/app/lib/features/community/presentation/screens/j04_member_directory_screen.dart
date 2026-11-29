import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../discovery/domain/entities/discovery_entities.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../discovery/presentation/dialogs/dlg_56_say_hi_dialog.dart';
import '../../../discovery/presentation/screens/d05_discover_home_screen.dart';

/// J04: Hub Member Directory (SCR-041)
/// Shows an honest unavailable notice for the managed membership API,
/// with a live city-level Discovery creator listing and navigation fallback.
class J04MemberDirectoryScreen extends ConsumerStatefulWidget {
  final String city;

  const J04MemberDirectoryScreen({super.key, required this.city});

  @override
  ConsumerState<J04MemberDirectoryScreen> createState() => _J04MemberDirectoryScreenState();
}

class _J04MemberDirectoryScreenState extends ConsumerState<J04MemberDirectoryScreen> {
  List<ProfileCardModel> _cityCreators = [];
  bool _isLoading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadCityCreators();
  }

  Future<void> _loadCityCreators() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final remoteDs = ref.read(moduleDDataSourceProvider);
      final list = await remoteDs.getDiscover(filter: FilterState(city: widget.city));
      if (mounted) {
        setState(() {
          _cityCreators = list;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = 'Could not load creators for ${widget.city}';
          _isLoading = false;
        });
      }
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
            Text('Hub Member Directory', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
            Text('🇮🇳 ${widget.city} Hub (SCR-041)', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
          ],
        ),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: _loadCityCreators,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Truthful Contract Gap Banner
              Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF9E6),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
                ),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Text('ℹ️ ', style: TextStyle(fontSize: 15)),
                        Text(
                          'Hub Membership Notice',
                          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: Color(0xFF7A5900)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Hub followings on CreatorConnect are city-string subscriptions, not a closed roster. A dedicated member directory endpoint is planned for v2.4.',
                      style: TextStyle(fontSize: 11.5, color: Color(0xFF5D4300), height: 1.4),
                    ),
                    const SizedBox(height: 10),
                    ElevatedButton.icon(
                      onPressed: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => D05DiscoverHomeScreen(
                              onOpenProfile: (id) => Navigator.pushNamed(context, '/profile/detail', arguments: id),
                              onOpenSearch: () => Navigator.pushNamed(context, '/search'),
                            ),
                          ),
                        );
                      },
                      icon: const Icon(Icons.explore_outlined, size: 15),
                      label: Text('Open Full Discovery (${widget.city})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.textPrimary,
                        foregroundColor: Colors.white,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),

              // Section Header: Active Local Creators
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Active Creators in ${widget.city}',
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                  ),
                  Text(
                    '${_cityCreators.length} Available',
                    style: const TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w700),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              if (_isLoading)
                const Center(
                  child: Padding(
                    padding: EdgeInsets.symmetric(vertical: 40),
                    child: CircularProgressIndicator(color: AppColors.textPrimary),
                  ),
                )
              else if (_errorMessage != null)
                Center(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 30),
                    child: Column(
                      children: [
                        const Text('⚠️', style: TextStyle(fontSize: 28)),
                        const SizedBox(height: 8),
                        Text(_errorMessage!, style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                        const SizedBox(height: 10),
                        OutlinedButton(
                          onPressed: _loadCityCreators,
                          child: const Text('Try Again', style: TextStyle(fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ),
                  ),
                )
              else if (_cityCreators.isEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 36, horizontal: 20),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      const Text('👥', style: TextStyle(fontSize: 32)),
                      const SizedBox(height: 8),
                      Text('No creators listed in ${widget.city} yet', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                      const SizedBox(height: 4),
                      const Text(
                        'Creators who set their primary location to this hub will appear here.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                )
              else
                ..._cityCreators.map((creator) => _buildCreatorRow(context, creator)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildCreatorRow(BuildContext context, ProfileCardModel creator) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: [
          // Avatar
          CircleAvatar(
            radius: 22,
            backgroundColor: AppColors.secondary,
            backgroundImage: creator.avatarUrl.isNotEmpty
                ? NetworkImage(creator.avatarUrl)
                : null,
            child: creator.avatarUrl.isEmpty
                ? Text(
                    creator.initials,
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.textPrimary),
                  )
                : null,
          ),
          const SizedBox(width: 12),

          // Name and Role Info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        creator.name,
                        style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (creator.isVerified) ...[
                      const SizedBox(width: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                        decoration: BoxDecoration(
                          color: AppColors.accentSky.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Text('PRO', style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w900, color: AppColors.textPrimary)),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  creator.role,
                  style: const TextStyle(fontSize: 10.5, color: AppColors.textSecondary, fontWeight: FontWeight.w600),
                ),
                if (creator.bio.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    creator.bio,
                    style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 8),

          // Action Buttons
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconButton(
                icon: const Icon(Icons.person_outline, size: 20, color: AppColors.textPrimary),
                tooltip: 'View Profile',
                onPressed: () {
                  Navigator.pushNamed(context, '/profile/detail', arguments: creator.id);
                },
              ),
              ElevatedButton(
                onPressed: () {
                  Dlg56SayHiDialog.show(
                    context,
                    recipientId: creator.id,
                    recipientName: creator.name,
                    role: creator.role,
                    city: creator.city,
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  elevation: 0,
                  minimumSize: const Size(0, 32),
                ),
                child: const Text('👋 Say Hi', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
