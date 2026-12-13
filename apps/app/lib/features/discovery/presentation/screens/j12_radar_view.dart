import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/discovery_entities.dart';
import '../widgets/j12_radar_canvas.dart';

/// J12 Radar — Nearby Creators (City Mode)
/// Redesigned with enlarged canvas, smooth card transitions, and a complete
/// accompanying results list ensuring 100% of discovered profiles remain accessible.
class J12RadarView extends StatefulWidget {
  final List<ProfileCardModel> creators;
  final String city;
  final ValueChanged<String> onOpenProfile;
  final ValueChanged<ProfileCardModel> onSayHi;
  final VoidCallback onSwitchToCollabs;

  const J12RadarView({
    super.key,
    required this.creators,
    required this.city,
    required this.onOpenProfile,
    required this.onSayHi,
    required this.onSwitchToCollabs,
  });

  @override
  State<J12RadarView> createState() => _J12RadarViewState();
}

class _J12RadarViewState extends State<J12RadarView> {
  ProfileCardModel? _selectedCreator;

  @override
  void initState() {
    super.initState();
    if (widget.creators.isNotEmpty) {
      _selectedCreator = widget.creators.first;
    }
  }

  @override
  void didUpdateWidget(covariant J12RadarView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.creators.isNotEmpty &&
        (_selectedCreator == null || !widget.creators.any((c) => c.id == _selectedCreator!.id))) {
      _selectedCreator = widget.creators.first;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.creators.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(28.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('🛰️', style: TextStyle(fontSize: 44)),
              const SizedBox(height: 14),
              const Text(
                'No creators active on radar in this city',
                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 6),
              const Text(
                'Try broadening your search or switching to all collabs list view.',
                style: TextStyle(color: AppColors.textMuted, fontSize: 12),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              OutlinedButton(
                onPressed: widget.onSwitchToCollabs,
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: AppColors.border, width: 1.5),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                ),
                child: const Text(
                  'View All Collabs',
                  style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w800, fontSize: 12),
                ),
              ),
            ],
          ),
        ),
      );
    }

    final activeCreator = _selectedCreator ?? widget.creators.first;
    final canvasVisibleLimit = math.min(widget.creators.length, 6);
    final canvasCreatorIds = widget.creators.take(canvasVisibleLimit).map((c) => c.id).toSet();

    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // GPS Distance Amber Gap Box (Truthful Contract State)
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            margin: const EdgeInsets.only(bottom: 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('⚠️ ', style: TextStyle(fontSize: 14)),
                Expanded(
                  child: RichText(
                    text: TextSpan(
                      style: const TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.45),
                      children: [
                        const TextSpan(
                          text: 'GPS distance not available — ',
                          style: TextStyle(fontWeight: FontWeight.w900),
                        ),
                        TextSpan(
                          text:
                              'backend returns city-level discovery results only. Showing creators in ${widget.city}. Concentric rings are illustrative visualizations; exact km placement requires a distanceKm field in the backend response.',
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Enlarged Radar Canvas (Capped at 320-360px)
          J12RadarCanvas(
            creators: widget.creators,
            selectedCreator: activeCreator,
            onSelectCreator: (creator) {
              setState(() => _selectedCreator = creator);
            },
          ),
          const SizedBox(height: 14),

          // Selected Creator Detail Card with Smooth Animated Transition
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 250),
            transitionBuilder: (child, animation) {
              return FadeTransition(
                opacity: animation,
                child: SlideTransition(
                  position: Tween<Offset>(
                    begin: const Offset(0.0, 0.05),
                    end: Offset.zero,
                  ).animate(animation),
                  child: child,
                ),
              );
            },
            child: Container(
              key: ValueKey(activeCreator.id),
              width: double.infinity,
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border, width: 1.5),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.04),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      CircleAvatar(
                        radius: 22,
                        backgroundColor: AppColors.primary,
                        backgroundImage: activeCreator.avatarUrl.isNotEmpty
                            ? NetworkImage(activeCreator.avatarUrl)
                            : null,
                        child: activeCreator.avatarUrl.isEmpty
                            ? Text(
                                activeCreator.name.isNotEmpty ? activeCreator.name[0].toUpperCase() : '?',
                                style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                              )
                            : null,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    activeCreator.name,
                                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                if (activeCreator.isVerified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(Icons.verified_rounded, size: 15, color: AppColors.success),
                                ],
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${activeCreator.role} · ${activeCreator.city} (city-level)',
                              style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      if (activeCreator.availableForCollab)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: const Color(0xFFE8F8F0),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: const Color(0xFF52C41A), width: 1),
                          ),
                          child: const Text(
                            'Open to Collab',
                            style: TextStyle(
                              fontSize: 9,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF237804),
                            ),
                          ),
                        ),
                    ],
                  ),
                  if (activeCreator.bio.isNotEmpty) ...[
                    const SizedBox(height: 9),
                    Text(
                      activeCreator.bio,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.4),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => widget.onOpenProfile(activeCreator.id),
                          style: OutlinedButton.styleFrom(
                            side: const BorderSide(color: AppColors.border, width: 1.5),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                            padding: const EdgeInsets.symmetric(vertical: 9),
                          ),
                          child: const Text(
                            'View Profile',
                            style: TextStyle(fontWeight: FontWeight.w700, fontSize: 11, color: AppColors.textPrimary),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ElevatedButton(
                          onPressed: () => widget.onSayHi(activeCreator),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: AppColors.textPrimary,
                            elevation: 0,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                            padding: const EdgeInsets.symmetric(vertical: 9),
                          ),
                          child: const Text(
                            '👋 Say Hi',
                            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 20),

          // Complete Accompanying Results List Header
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'All Creators in ${widget.city} (${widget.creators.length})',
                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.textPrimary),
              ),
              Text(
                'Top $canvasVisibleLimit on Radar',
                style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.textMuted),
              ),
            ],
          ),
          const SizedBox(height: 8),

          // List of all discovered profiles (ensures all profiles remain accessible beyond canvas)
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: widget.creators.length,
            itemBuilder: (context, index) {
              final creator = widget.creators[index];
              final isSelected = creator.id == activeCreator.id;
              final onCanvas = canvasCreatorIds.contains(creator.id);

              return Container(
                margin: const EdgeInsets.only(bottom: 8),
                decoration: BoxDecoration(
                  color: isSelected ? const Color(0xFFFFFDF5) : AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: isSelected ? AppColors.primary : AppColors.border,
                    width: isSelected ? 1.6 : 1.0,
                  ),
                ),
                child: ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                  leading: Stack(
                    children: [
                      CircleAvatar(
                        radius: 20,
                        backgroundColor: AppColors.primary,
                        backgroundImage: creator.avatarUrl.isNotEmpty
                            ? NetworkImage(creator.avatarUrl)
                            : null,
                        child: creator.avatarUrl.isEmpty
                            ? Text(
                                creator.name.isNotEmpty ? creator.name[0].toUpperCase() : '?',
                                style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                              )
                            : null,
                      ),
                      if (onCanvas)
                        Positioned(
                          right: 0,
                          bottom: 0,
                          child: Container(
                            width: 10,
                            height: 10,
                            decoration: BoxDecoration(
                              color: AppColors.primary,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 1.5),
                            ),
                          ),
                        ),
                    ],
                  ),
                  title: Row(
                    children: [
                      Flexible(
                        child: Text(
                          creator.name,
                          style: TextStyle(
                            fontWeight: isSelected ? FontWeight.w900 : FontWeight.w800,
                            fontSize: 12.5,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      if (creator.isVerified) ...[
                        const SizedBox(width: 4),
                        const Icon(Icons.verified_rounded, size: 13, color: AppColors.success),
                      ],
                    ],
                  ),
                  subtitle: Text(
                    '${creator.role} · ${creator.city}',
                    style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      OutlinedButton(
                        onPressed: () => widget.onOpenProfile(creator.id),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: AppColors.border),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          minimumSize: const Size(50, 28),
                        ),
                        child: const Text('Profile', style: TextStyle(fontSize: 10, color: AppColors.textPrimary, fontWeight: FontWeight.w700)),
                      ),
                      const SizedBox(width: 6),
                      ElevatedButton(
                        onPressed: () => widget.onSayHi(creator),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          minimumSize: const Size(50, 28),
                        ),
                        child: const Text('Say Hi', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900)),
                      ),
                    ],
                  ),
                  onTap: () {
                    setState(() => _selectedCreator = creator);
                  },
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
