import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g13_project_completed_screen.dart';

/// G12: Brand Review Delivery (Inspect submitted asset, Request Changes, or Approve).
class G12ReviewDeliveryScreen extends ConsumerStatefulWidget {
  final ModuleGProjectEntity project;
  final ProjectDeliverableEntity deliverable;

  const G12ReviewDeliveryScreen({
    super.key,
    required this.project,
    required this.deliverable,
  });

  @override
  ConsumerState<G12ReviewDeliveryScreen> createState() =>
      _G12ReviewDeliveryScreenState();
}

class _G12ReviewDeliveryScreenState
    extends ConsumerState<G12ReviewDeliveryScreen> {
  List<DeliverableSubmissionEntity> _submissions = const [];
  DeliverableAttachmentEntity? _attachment;
  bool _loadingDetails = true;
  bool _acting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadSubmissionAndAttachment();
  }

  Future<void> _loadSubmissionAndAttachment() async {
    setState(() {
      _loadingDetails = true;
      _error = null;
    });
    final ds = ref.read(moduleGRemoteDataSourceProvider);
    try {
      final subs = await ds.getDeliverableSubmissions(
        widget.project.id,
        widget.deliverable.id,
      );
      DeliverableAttachmentEntity? att;
      final assetId = widget.deliverable.submittedAssetId ??
          (subs.isNotEmpty ? subs.first.submittedAssetId : null);
      if (assetId != null && assetId.isNotEmpty) {
        try {
          att = await ds.getDeliverableAttachment(
            widget.project.id,
            widget.deliverable.id,
            assetId,
          );
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() {
        _submissions = subs;
        _attachment = att;
        _loadingDetails = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingDetails = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.reviewLoad',
        );
      });
    }
  }

  Future<void> _openAttachment() async {
    final url = _attachment?.downloadUrl;
    if (url == null || url.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Signed download URL unavailable right now.'),
        ),
      );
      return;
    }
    final uri = Uri.tryParse(url);
    if (uri != null && await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  Future<void> _requestChanges() async {
    if (_acting) return;
    final notes = await ModuleGDialogs.showRequestChanges(context);
    if (notes == null || !mounted) return;

    setState(() => _acting = true);
    try {
      await ref.read(moduleGRemoteDataSourceProvider).reviewDeliverable(
            widget.project.id,
            widget.deliverable.id,
            action: 'REQUEST_REVISION',
            notes: notes,
            idempotencyKey:
                'rev-${widget.deliverable.id}-${DateTime.now().microsecondsSinceEpoch}',
          );
      ref.invalidate(projectDetailProvider(widget.project.id));
      ref.invalidate(myProjectsProvider);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Revision request sent to creator.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _acting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(
              e,
              operation: 'module_g.requestRevision',
            ),
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
    }
  }

  Future<void> _approve() async {
    if (_acting) return;
    final confirm = await ModuleGDialogs.showApproveDelivery(
      context,
      deliverableTitle: widget.deliverable.title,
    );
    if (!confirm || !mounted) return;

    setState(() => _acting = true);
    try {
      final ds = ref.read(moduleGRemoteDataSourceProvider);
      await ds.reviewDeliverable(
        widget.project.id,
        widget.deliverable.id,
        action: 'APPROVE',
        idempotencyKey:
            'app-${widget.deliverable.id}-${DateTime.now().microsecondsSinceEpoch}',
      );
      final updatedProject = await ds.getProjectById(widget.project.id);
      EscrowBalanceEntity? escrow;
      try {
        escrow = await ds.getProjectEscrowBalance(widget.project.id);
      } catch (_) {}

      ref.invalidate(projectDetailProvider(widget.project.id));
      ref.invalidate(projectEscrowProvider(widget.project.id));
      ref.invalidate(myProjectsProvider);
      ref.invalidate(assignmentDetailProvider(widget.project.assignmentId));
      ref.invalidate(brandMyBriefsProvider);
      ref.invalidate(moduleGMyApplicationsProvider);
      if (!mounted) return;

      final isCompleted =
          updatedProject.status == ModuleGProjectStatus.completed ||
              updatedProject.status == ModuleGProjectStatus.approved;
      if (isCompleted && escrow != null && escrow.balanceMinor > 0) {
        final releaseNow = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            backgroundColor: ModuleGColors.surface,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(22),
            ),
            title: const Text(
              'Release Escrow to Complete?',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
            ),
            content: Text(
              'All deliverables are approved. Release ${escrow!.balanceFormatted} held in escrow to the creator now?',
              style: const TextStyle(fontSize: 13, height: 1.4),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Later'),
              ),
              ElevatedButton(
                onPressed: () => Navigator.pop(ctx, true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: ModuleGColors.primary,
                  foregroundColor: ModuleGColors.ink,
                ),
                child: const Text('Release & Complete'),
              ),
            ],
          ),
        );
        if (releaseNow == true && mounted) {
          final rel = await ds.releaseProjectEscrow(widget.project.id);
          final userId =
              ref.read(moduleGRoleContextProvider).valueOrNull?.userId;
          await ref
              .read(moduleGLocalDataSourceProvider)
              .saveSimulatedPaymentReceipt(
            widget.project.id,
            {
              'id':
                  'rel-${widget.project.id}-${DateTime.now().millisecondsSinceEpoch}',
              'kind': 'ESCROW_RELEASED',
              'status': 'TEST_PAYMENT_SUCCEEDED',
              'amount': rel.releasedAmountMinor,
              'currency': rel.currency,
              'isSimulated': true,
              'recordedAt': DateTime.now().toUtc().toIso8601String(),
            },
            userId: userId,
          );
          ref.invalidate(projectEscrowProvider(widget.project.id));
          ref.invalidate(projectSimulatedReceiptsProvider(widget.project.id));
          ref.invalidate(projectDetailProvider(widget.project.id));
          ref.invalidate(myProjectsProvider);
        }
      }

      if (!mounted) return;
      if (isCompleted) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute<void>(
            builder: (_) => G13ProjectCompletedScreen(
              projectId: updatedProject.id,
              initialProject: updatedProject,
            ),
          ),
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Deliverable approved.'),
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pop(context, true);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _acting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(
              e,
              operation: 'module_g.approveDelivery',
            ),
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final handInNote = widget.deliverable.submissionNotes ??
        (_submissions.isNotEmpty ? _submissions.first.submissionNotes : null);

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Review',
              italicAccent: 'Delivery',
              subtitle: widget.deliverable.title,
            ),
            Expanded(
              child: _loadingDetails
                  ? const ModuleGLoadingSkeleton(count: 2)
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                      children: [
                        if (_error != null)
                          ModuleGCard(
                            danger: true,
                            child: Text(
                              _error!,
                              style: const TextStyle(color: ModuleGColors.error),
                            ),
                          ),
                        ModuleGCard(
                          highlight: true,
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'SUBMISSION STATUS',
                                      style: ModuleGTypography.sectionLabel(),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      widget.deliverable.status.label,
                                      style: ModuleGTypography.cardTitle(),
                                    ),
                                  ],
                                ),
                              ),
                              ModuleGTag(
                                label: '${_submissions.length} Submission(s)',
                                tone: ModuleGTagTone.dark,
                              ),
                            ],
                          ),
                        ),
                        Text(
                          'SUBMITTED ASSET',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                        const SizedBox(height: 6),
                        if (_attachment == null)
                          ModuleGCard(
                            child: Text(
                              'No media attachment on this submission.',
                              style: ModuleGTypography.metadata(),
                            ),
                          )
                        else
                          ModuleGCard(
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.cloud_download_outlined,
                                  color: ModuleGColors.ink,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _attachment!.originalName,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                      Text(
                                        '${(_attachment!.byteSize / 1024).toStringAsFixed(1)} KB · ${_attachment!.status}',
                                        style: ModuleGTypography.metadata(),
                                      ),
                                    ],
                                  ),
                                ),
                                ModuleGPillButton(
                                  label: 'Open',
                                  style: ModuleGButtonStyle.outline,
                                  compact: true,
                                  onPressed: _openAttachment,
                                ),
                              ],
                            ),
                          ),
                        const SizedBox(height: 8),
                        Text(
                          'CREATOR HAND-IN NOTE',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                        const SizedBox(height: 6),
                        ModuleGCard(
                          child: Text(
                            (handInNote == null || handInNote.trim().isEmpty)
                                ? 'No note included with this submission.'
                                : handInNote.trim(),
                            style: ModuleGTypography.body()
                                .copyWith(color: ModuleGColors.ink),
                          ),
                        ),
                        if (_submissions.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          Text(
                            'SUBMISSION VERSIONS',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 6),
                          ..._submissions.map(
                            (s) => ModuleGCard(
                              padding: const EdgeInsets.all(11),
                              child: Row(
                                children: [
                                  ModuleGTag(
                                    label: 'v${s.version}',
                                    tone: ModuleGTagTone.gray,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      ModuleGDates.formatDateTime(
                                        s.submittedAt,
                                      ),
                                      style: ModuleGTypography.metadata(),
                                    ),
                                  ),
                                  ModuleGTag(
                                    label: s.reviewStatus.label,
                                    tone: ModuleGTagTone.yellow,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                border: Border(
                  top: BorderSide(color: ModuleGColors.divider, width: 1.5),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: ModuleGPillButton(
                      label: 'Request Changes',
                      style: ModuleGButtonStyle.outline,
                      onPressed: _acting ? null : _requestChanges,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: ModuleGPillButton(
                      label: 'Approve ✓',
                      style: ModuleGButtonStyle.primary,
                      isLoading: _acting,
                      onPressed: _acting ? null : _approve,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
