import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_71_hub_limit_dialog.dart';

/// J08: Hubs & Following Management (SCR-045)
class J08HubsScreen extends ConsumerStatefulWidget {
  const J08HubsScreen({super.key});

  @override
  ConsumerState<J08HubsScreen> createState() => _J08HubsScreenState();
}

class _J08HubsScreenState extends ConsumerState<J08HubsScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';

  static const List<String> _allIndianHubs = [
    'Noida',
    'Mumbai',
    'Delhi',
    'Bengaluru',
    'Hyderabad',
    'Chennai',
    'Pune',
    'Kolkata',
    'Ahmedabad',
    'Jaipur',
    'Chandigarh',
    'Kochi',
    'Goa',
    'Indore',
    'Lucknow',
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _tryFollow(String city, List<String> currentHubs) async {
    if (currentHubs.length >= 5) {
      Dlg71HubLimitDialog.show(
        context,
        followedHubs: currentHubs,
        onUnfollow: (unfollowCity) async {
          await ref.read(followedHubsProvider.notifier).unfollow(unfollowCity);
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text('Unfollowed $unfollowCity Hub')),
            );
          }
        },
      );
      return;
    }

    final success = await ref.read(followedHubsProvider.notifier).follow(city);
    if (mounted) {
      if (success) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Now following $city Hub!'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not follow hub. Please check your connection.'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  void _unfollow(String city) async {
    final success = await ref.read(followedHubsProvider.notifier).unfollow(city);
    if (mounted && success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Unfollowed $city Hub'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final followedHubsAsync = ref.watch(followedHubsProvider);
    final activeCity = ref.watch(currentHubCityProvider);

    final followedHubs = followedHubsAsync.value ?? ['Noida', 'Mumbai', 'Delhi'];
    final filteredAvailableHubs = _allIndianHubs.where((h) {
      if (_searchQuery.isEmpty) return true;
      return h.toLowerCase().contains(_searchQuery.toLowerCase());
    }).toList();

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Text('Hubs & Following', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Quota Card (Max 5 per SOW §3)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.border),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.04),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Followed Hubs Quota',
                        style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: followedHubs.length >= 5 ? const Color(0xFFFEE2E2) : AppColors.backgroundSecondary,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: followedHubs.length >= 5 ? AppColors.error : AppColors.border,
                          ),
                        ),
                        child: Text(
                          '${followedHubs.length} / 5 Hubs',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 11,
                            color: followedHubs.length >= 5 ? AppColors.error : AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: (followedHubs.length / 5.0).clamp(0.0, 1.0),
                      backgroundColor: AppColors.backgroundSecondary,
                      valueColor: AlwaysStoppedAnimation<Color>(
                        followedHubs.length >= 5 ? AppColors.error : AppColors.primary,
                      ),
                      minHeight: 6,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Per SOW §3, you can follow up to 5 city hubs to receive local feeds, opportunity calls, and meetup invitations.',
                    style: TextStyle(fontSize: 11, color: AppColors.textMuted, height: 1.3),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Active Followed Hubs Section
            const Text(
              'Your Active City Hubs',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
            ),
            const SizedBox(height: 10),

            if (followedHubs.isEmpty)
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.border),
                ),
                child: const Center(
                  child: Text('No hubs followed yet. Join a city hub below!', style: TextStyle(fontSize: 12, color: AppColors.textMuted)),
                ),
              )
            else
              ...followedHubs.map((city) {
                final isCurrent = city.toLowerCase() == activeCity.toLowerCase();
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: isCurrent ? const Color(0xFFFFFDF5) : AppColors.surface,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: isCurrent ? AppColors.primary : AppColors.border,
                      width: isCurrent ? 1.5 : 1.0,
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          const Text('🇮🇳', style: TextStyle(fontSize: 18)),
                          const SizedBox(width: 10),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Text(
                                    '$city Hub',
                                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                                  ),
                                  if (isCurrent) ...[
                                    const SizedBox(width: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                                      decoration: BoxDecoration(
                                        color: AppColors.primary,
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                      child: const Text('Active', style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w900)),
                                    ),
                                  ],
                                ],
                              ),
                              Text(
                                isCurrent ? 'Current feed selection' : 'Tap to switch feed',
                                style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                              ),
                            ],
                          ),
                        ],
                      ),
                      Row(
                        children: [
                          if (!isCurrent)
                            TextButton(
                              onPressed: () {
                                ref.read(currentHubCityProvider.notifier).state = city;
                              },
                              child: const Text('Switch', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
                            ),
                          OutlinedButton(
                            onPressed: () => _unfollow(city),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.error,
                              side: const BorderSide(color: AppColors.border),
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              minimumSize: const Size(0, 30),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                            ),
                            child: const Text('Unfollow', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 10.5)),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }),

            const SizedBox(height: 24),

            // Explore & Join Other City Hubs
            const Text(
              'Explore Regional Hubs in India',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
            ),
            const SizedBox(height: 8),

            // City Search Box
            TextField(
              controller: _searchController,
              onChanged: (val) => setState(() => _searchQuery = val),
              decoration: InputDecoration(
                hintText: 'Search Indian cities...',
                hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                prefixIcon: const Icon(Icons.search_rounded, size: 18, color: AppColors.textMuted),
                filled: true,
                fillColor: AppColors.surface,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                contentPadding: const EdgeInsets.symmetric(vertical: 10),
                isDense: true,
              ),
            ),
            const SizedBox(height: 12),

            ...filteredAvailableHubs.map((city) {
              final isFollowing = followedHubs.map((c) => c.toLowerCase()).contains(city.toLowerCase());

              return Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        const Text('🇮🇳', style: TextStyle(fontSize: 18)),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '$city Hub',
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                            ),
                            const Text(
                              'Regional Creator Circle',
                              style: TextStyle(fontSize: 10, color: AppColors.textMuted),
                            ),
                          ],
                        ),
                      ],
                    ),
                    if (isFollowing)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: AppColors.backgroundSecondary,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.check_rounded, size: 13, color: AppColors.textPrimary),
                            SizedBox(width: 4),
                            Text('Following', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11, color: AppColors.textPrimary)),
                          ],
                        ),
                      )
                    else
                      ElevatedButton(
                        onPressed: () => _tryFollow(city, followedHubs),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                          elevation: 0,
                          minimumSize: const Size(0, 32),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                        ),
                        child: const Text('+ Follow', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11)),
                      ),
                  ],
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}
