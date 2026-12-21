import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../module_g/domain/entities/assignment_permissions.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../domain/entities/campaign_entities.dart';
import '../controllers/campaign_controllers.dart';

class E08SubmitApplicationScreen extends ConsumerStatefulWidget {
  final CampaignBrief brief;

  const E08SubmitApplicationScreen({super.key, required this.brief});

  @override
  ConsumerState<E08SubmitApplicationScreen> createState() => _E08SubmitApplicationScreenState();
}

class _E08SubmitApplicationScreenState extends ConsumerState<E08SubmitApplicationScreen> {
  late final TextEditingController _rateCtrl;
  final _coverCtrl = TextEditingController();
  final _daysCtrl = TextEditingController(text: '4');
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _rateCtrl = TextEditingController(
      text: widget.brief.budgetMin > 0 ? widget.brief.budgetMin.toString() : '',
    );
  }

  @override
  void dispose() {
    _rateCtrl.dispose();
    _coverCtrl.dispose();
    _daysCtrl.dispose();
    super.dispose();
  }

  Future<void> _onSubmit() async {
    if (_isSubmitting) return;
    final rate = int.tryParse(_rateCtrl.text.trim());
    final days = int.tryParse(_daysCtrl.text.trim());
    final cover = _coverCtrl.text.trim();

    if (rate == null || rate <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a valid positive proposed rate.')),
      );
      return;
    }
    if (days == null || days < 1 || days > 365) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Turnaround must be between 1 and 365 days.')),
      );
      return;
    }
    if (cover.length < 20) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please include at least 20 characters in your cover pitch.')),
      );
      return;
    }

    setState(() => _isSubmitting = true);
    try {
      final repo = ref.read(campaignRepositoryProvider);
      await repo.submitApplication(
        briefId: widget.brief.id,
        proposedRate: rate,
        coverLetter: cover,
        estimatedDays: days,
      );

      if (mounted) {
        ref.invalidate(moduleGMyApplicationsProvider);
        ref.invalidate(creatorApplicationsProvider);
        Navigator.pushReplacementNamed(context, '/campaigns/my-applications');
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Proposal submitted successfully!'),
            backgroundColor: Color(0xFF2E7D32),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(e, operation: 'campaign.apply'),
            ),
            backgroundColor: AppColors.error,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final roleAsync = ref.watch(moduleGRoleContextProvider);
    final roleContext = roleAsync.valueOrNull;
    final ownedIds = ref.watch(brandOwnedAssignmentIdsProvider).valueOrNull;
    final myApps = ref.watch(moduleGMyApplicationsProvider);
    final appliedApp = myApps.items.cast<ModuleGApplicationEntity?>().firstWhere(
          (a) =>
              a?.assignmentId == widget.brief.id &&
              a?.status != ModuleGApplicationStatus.withdrawn,
          orElse: () => null,
        );
    final hasApplied = appliedApp != null;
    final now = DateTime.now();
    final assignmentProxy = AssignmentEntity(
      id: widget.brief.id,
      brandId: widget.brief.brandId,
      title: widget.brief.title,
      description: widget.brief.description,
      budgetType: ModuleGBudgetType.fromString(widget.brief.budgetType.key),
      budgetMinMinor: widget.brief.budgetMin * 100,
      budgetMaxMinor: widget.brief.budgetMax * 100,
      currency: widget.brief.currency,
      deadline: DateTime.tryParse(widget.brief.deadline) ??
          now.add(const Duration(days: 7)),
      isRemote: widget.brief.location.toLowerCase().contains('remote'),
      status: ModuleGAssignmentStatus.fromString(widget.brief.status.key),
      version: 1,
      createdAt: now,
      updatedAt: now,
    );
    final perms = AssignmentPermissions.evaluate(
      isAuthLoading: roleAsync.isLoading,
      roleContext: roleContext,
      assignment: assignmentProxy,
      existingApplication: appliedApp,
      serverOwnedAssignmentIds: ownedIds,
    );

    if (roleAsync.isLoading) {
      return Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        appBar: AppBar(backgroundColor: Colors.white, elevation: 0),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (!perms.canApply) {
      final msg = perms.isOwner
          ? 'You cannot apply to your own brand brief.'
          : hasApplied
              ? 'You have already applied to this brief.'
              : !assignmentProxy.isOpenForApplications
                  ? 'Applications for this brief have closed.'
                  : 'Only eligible Creator or Professional accounts can apply.';
      return Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        appBar: AppBar(
          backgroundColor: Colors.white,
          elevation: 0,
          title: Text(
            'Submit Proposal',
            style: AppTypography.headingMedium(color: AppColors.textPrimary),
          ),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Text(
              msg,
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: Text(
          'Submit Proposal / Pitch',
          style: AppTypography.headingMedium(color: AppColors.textPrimary),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Brief summary card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.surfacePure,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.borderLight),
                ),
                child: Row(
                  children: [
                    CreatorAvatarImage(
                      imageUrl: widget.brief.brandLogo,
                      name: widget.brief.brandName,
                      size: 40,
                      borderRadius: 20,
                      backgroundColor: AppColors.backgroundSecondary,
                      foregroundColor: AppColors.textPrimary,
                      borderColor: AppColors.border,
                      borderWidth: 1,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(widget.brief.brandName, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: AppColors.textMuted)),
                          const SizedBox(height: 2),
                          Text(widget.brief.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: AppColors.textPrimary), maxLines: 1, overflow: TextOverflow.ellipsis),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),

              const Text('Proposed Rate (INR ₹)', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
              const SizedBox(height: 8),
              TextField(
                controller: _rateCtrl,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  prefixText: '₹ ',
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                ),
              ),
              const SizedBox(height: 20),

              const Text('Estimated Turnaround (Days)', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
              const SizedBox(height: 8),
              TextField(
                controller: _daysCtrl,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  suffixText: ' days',
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                ),
              ),
              const SizedBox(height: 20),

              const Text('Cover Letter & Creative Pitch', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
              const SizedBox(height: 4),
              const Text('Highlight why your audience aligns with this brief and your previous relevant work.', style: TextStyle(fontSize: 12, color: AppColors.textMuted)),
              const SizedBox(height: 8),
              TextField(
                controller: _coverCtrl,
                maxLines: 5,
                decoration: InputDecoration(
                  hintText: 'Hi team, I love your brand and my audience in Mumbai would resonate deeply with...',
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                ),
              ),
              const SizedBox(height: 32),

              SizedBox(
                width: double.infinity,
                height: 52,
                child: ElevatedButton(
                  onPressed: _isSubmitting ? null : _onSubmit,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  ),
                  child: _isSubmitting
                      ? const CircularProgressIndicator(color: AppColors.textPrimary)
                      : const Text('Send Proposal →', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
