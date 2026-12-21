import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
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
            duration: MediaQuery.disableAnimationsOf(context)
                ? Duration.zero
                : const Duration(milliseconds: 240),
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
                gradient: const LinearGradient(
                  colors: [AppColors.tintSun, AppColors.surface],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  stops: [0.0, 0.72],
                ),
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.primary, width: 1.5),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.primary.withValues(alpha: 0.16),
                    blurRadius: 12,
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
                      CreatorAvatarImage(
                        imageUrl: activeCreator.avatarUrl,
                        name: activeCreator.name,
                        size: 42,
                        borderRadius: 999,
                        backgroundColor: AppColors.accent,
                        showOnlineDot: activeCreator.availableForCollab,
                        singleInitial: true,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Flexible(
                                      child: Text(
                                        activeCreator.name,
                                        style: AppTypography.headingMedium()
                                            .copyWith(
                                              fontSize: 15.5,
                                              fontWeight: FontWeight.w800,
                                            ),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    if (activeCreator.isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(
                                        Icons.verified_rounded,
                                        size: 15,
                                        color: AppColors.success,
                                      ),
                                    ],
                                  ],
                                ),
                                if (activeCreator.availableForCollab)
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: AppColors.successBg,
                                      borderRadius: BorderRadius.circular(999),
                                      border: Border.all(
                                        color: AppColors.success.withValues(
                                          alpha: 0.35,
                                        ),
                                      ),
                                    ),
                                    child: const Text(
                                      'Open to Collab',
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.success,
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${activeCreator.role} · ${activeCreator.city} (city-level)',
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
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
                      style: AppTypography.bodyMedium().copyWith(
                        fontSize: 13,
                        color: AppColors.textSecondary,
                        height: 1.4,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      alignment: WrapAlignment.spaceBetween,
                      children: [
                        OutlinedButton(
                          onPressed: () =>
                              widget.onOpenProfile(activeCreator.id),
                          style: OutlinedButton.styleFrom(
                            backgroundColor: AppColors.surface,
                            foregroundColor: AppColors.textPrimary,
                            side: const BorderSide(
                              color: AppColors.textPrimary,
                              width: 1.4,
                            ),
                            minimumSize: const Size(110, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 14),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                          child: const Text(
                            'View Profile',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 12,
                            ),
                          ),
                        ),
                        ElevatedButton(
                          onPressed: () => widget.onSayHi(activeCreator),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: AppColors.textPrimary,
                            elevation: 0,
                            minimumSize: const Size(120, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                          child: const Text(
                            '👋 Say Hi',
                            style: TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 20),

          // Complete Accompanying Results List Header
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 4,
            children: [
              Text(
                'All Creators in ${widget.city} (${widget.creators.length})',
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 14,
                  color: AppColors.textPrimary,
                ),
              ),
              Text(
                'Top $canvasVisibleLimit on Radar',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),

          // List of all discovered profiles (responsive without trailing overflow)
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: widget.creators.length,
            itemBuilder: (context, index) {
              final creator = widget.creators[index];
              final isSelected = creator.id == activeCreator.id;
              final onCanvas = canvasCreatorIds.contains(creator.id);

              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Material(
                  color: isSelected ? AppColors.tintSun : AppColors.surfacePure,
                  borderRadius: BorderRadius.circular(22),
                  child: InkWell(
                    onTap: () => setState(() => _selectedCreator = creator),
                    borderRadius: BorderRadius.circular(22),
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: isSelected
                              ? AppColors.primary
                              : const Color(0xFFEBE5D9),
                          width: isSelected ? 1.5 : 1.0,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.textPrimary.withValues(alpha: 0.04),
                            blurRadius: 14,
                            offset: const Offset(0, 5),
                          ),
                        ],
                      ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Stack(
                            clipBehavior: Clip.none,
                            children: [
                              CreatorAvatarImage(
                                imageUrl: creator.avatarUrl,
                                name: creator.name,
                                size: 40,
                                borderRadius: 999,
                                singleInitial: true,
                              ),
                              if (onCanvas)
                                Positioned(
                                  right: -1,
                                  bottom: -1,
                                  child: Container(
                                    width: 11,
                                    height: 11,
                                    decoration: BoxDecoration(
                                      color: AppColors.primary,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: Colors.white,
                                        width: 1.5,
                                      ),
                                    ),
                                  ),
                                ),
                            ],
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
                                        creator.name,
                                        style: TextStyle(
                                          fontWeight: isSelected
                                              ? FontWeight.w900
                                              : FontWeight.w800,
                                          fontSize: 13.5,
                                        ),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    if (creator.isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(
                                        Icons.verified_rounded,
                                        size: 14,
                                        color: AppColors.success,
                                      ),
                                    ],
                                  ],
                                ),
                                Text(
                                  '${creator.role} · ${creator.city}',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    color: AppColors.textMuted,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton(
                            onPressed: () => widget.onOpenProfile(creator.id),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: AppColors.border),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(999),
                              ),
                              minimumSize: const Size(0, 40),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                            ),
                            child: const Text(
                              'Profile',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textPrimary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          ElevatedButton(
                            onPressed: () => widget.onSayHi(creator),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              elevation: 0,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(999),
                              ),
                              minimumSize: const Size(0, 40),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                            ),
                            child: const Text(
                              'Say Hi',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                  ),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
