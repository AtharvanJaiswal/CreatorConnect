import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/discovery_entities.dart';
import '../widgets/j12_radar_canvas.dart';

/// J12 Radar — Nearby Creators (City Mode)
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
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('🛰️', style: TextStyle(fontSize: 40)),
              const SizedBox(height: 12),
              const Text(
                'No creators active on radar in this city',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 6),
              const Text(
                'Try broadening your search or switching to all collabs list view.',
                style: TextStyle(color: AppColors.textMuted, fontSize: 12),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: widget.onSwitchToCollabs,
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: AppColors.border, width: 1.5),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                ),
                child: const Text('View All Collabs', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w700)),
              ),
            ],
          ),
        ),
      );
    }

    final activeCreator = _selectedCreator ?? widget.creators.first;

    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      child: Column(
        children: [
          // GPS Distance Amber Gap Box
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            margin: const EdgeInsets.only(bottom: 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('⚠️ ', style: TextStyle(fontSize: 13)),
                Expanded(
                  child: RichText(
                    text: TextSpan(
                      style: const TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.4),
                      children: [
                        const TextSpan(
                          text: 'GPS distance not available — ',
                          style: TextStyle(fontWeight: FontWeight.w900),
                        ),
                        TextSpan(
                          text:
                              'backend returns city-level results only. Showing creators in ${widget.city}. Ring distances are illustrative; exact km placement requires a distanceKm field in the discovery response.',
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Radar Canvas
          J12RadarCanvas(
            creators: widget.creators,
            selectedCreator: activeCreator,
            onSelectCreator: (creator) {
              setState(() => _selectedCreator = creator);
            },
          ),
          const SizedBox(height: 12),

          // Selected Creator Detail Card
          Container(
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
                      radius: 20,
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
                                  style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              if (activeCreator.isVerified) ...[
                                const SizedBox(width: 4),
                                const Icon(Icons.verified_rounded, size: 14, color: AppColors.success),
                              ],
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${activeCreator.role} · ${activeCreator.city} (city-level)',
                            style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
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
                  const SizedBox(height: 8),
                  Text(
                    activeCreator.bio,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.35),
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
                        child: const Text('View Profile', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 11, color: AppColors.textPrimary)),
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
        ],
      ),
    );
  }
}
