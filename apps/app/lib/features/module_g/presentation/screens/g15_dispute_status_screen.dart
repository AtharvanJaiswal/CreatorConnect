import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';

/// G15: Dispute Case Status, Operations Resolution, and Audit History Timeline.
class G15DisputeStatusScreen extends ConsumerWidget {
  final String disputeId;
  final ModuleGDisputeEntity? initialDispute;

  const G15DisputeStatusScreen({
    super.key,
    required this.disputeId,
    this.initialDispute,
  });

  ModuleGTagTone _tone(ModuleGDisputeStatus status) {
    if (status.isResolvedOrClosed) return ModuleGTagTone.mint;
    if (status == ModuleGDisputeStatus.evidenceRequested) {
      return ModuleGTagTone.warn;
    }
    return ModuleGTagTone.yellow;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncDispute = ref.watch(disputeDetailProvider(disputeId));
    final dispute = asyncDispute.valueOrNull ?? initialDispute;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Dispute',
              italicAccent: 'Status',
              subtitle: dispute?.caseCode,
              actions: [
                if (dispute != null)
                  ModuleGTag(
                    label: dispute.status.label,
                    tone: _tone(dispute.status),
                  ),
              ],
            ),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                onRefresh: () async =>
                    ref.invalidate(disputeDetailProvider(disputeId)),
                child: dispute == null
                    ? asyncDispute.when(
                        loading: () => const ModuleGLoadingSkeleton(count: 3),
                        error: (e, _) => ModuleGErrorState(
                          message: 'Couldn\'t load dispute case details.',
                          onRetry: () =>
                              ref.invalidate(disputeDetailProvider(disputeId)),
                        ),
                        data: (d) => _buildContent(context, d),
                      )
                    : _buildContent(context, dispute),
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
              child: ModuleGPillButton(
                label: 'Back to Project Workspace',
                style: ModuleGButtonStyle.dark,
                fullWidth: true,
                onPressed: () => Navigator.maybePop(context),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildContent(BuildContext context, ModuleGDisputeEntity dispute) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
      children: [
        ModuleGDarkHeroCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: ModuleGColors.primary,
                      borderRadius: BorderRadius.circular(7),
                    ),
                    child: Text(
                      dispute.caseCode,
                      style: ModuleGTypography.mono(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                  const Spacer(),
                  if (dispute.deadline != null)
                    Text(
                      'Review SLA: ${ModuleGDates.formatShortDate(dispute.deadline!)}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: Color(0xCCFAF6EF),
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                dispute.reason.label,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w900,
                  color: ModuleGColors.bgPrimary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Opened ${ModuleGDates.formatDateTime(dispute.createdAt)}',
                style: const TextStyle(
                  fontSize: 12.5,
                  color: Color(0xAAFAF6EF),
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 14),
              ModuleGProgressTrack(
                totalSegments: 3,
                activeIndex: dispute.status.progressIndex,
              ),
              const SizedBox(height: 6),
              const Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Submitted', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                  Text('In Review', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                  Text('Resolved', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                ],
              ),
            ],
          ),
        ),
        Text('CASE SUMMARY', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        ModuleGCard(
          child: Text(
            dispute.description,
            style: ModuleGTypography.body().copyWith(color: ModuleGColors.ink),
          ),
        ),
        if (dispute.resolutionReason != null ||
            dispute.resolutionNotes != null) ...[
          Text('OPERATIONS DECISION', style: ModuleGTypography.sectionLabel()),
          const SizedBox(height: 6),
          ModuleGCard(
            highlight: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (dispute.resolutionReason != null)
                  Text(
                    dispute.resolutionReason!,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: ModuleGColors.ink,
                    ),
                  ),
                if (dispute.resolutionNotes != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    dispute.resolutionNotes!,
                    style: ModuleGTypography.body().copyWith(fontSize: 13),
                  ),
                ],
              ],
            ),
          ),
        ],
        Text(
          'SUBMITTED EVIDENCE (${dispute.evidence.length})',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 6),
        if (dispute.evidence.isEmpty)
          ModuleGCard(
            child: Text(
              'No evidence items attached to this case.',
              style: ModuleGTypography.metadata(),
            ),
          )
        else
          ...dispute.evidence.map(
            (ev) => ModuleGCard(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  const Icon(
                    Icons.folder_zip_outlined,
                    size: 18,
                    color: ModuleGColors.ink,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          ev.title,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (ev.description != null)
                          Text(
                            ev.description!,
                            style: ModuleGTypography.metadata(),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 6),
        Text('CASE TIMELINE', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        if (dispute.history.isEmpty)
          ModuleGCard(
            child: Text(
              'Case submitted on ${ModuleGDates.formatDateTime(dispute.createdAt)}.',
              style: ModuleGTypography.metadata(),
            ),
          )
        else
          ModuleGCard(
            child: Column(
              children: dispute.history
                  .map(
                    (h) => Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.circle,
                            size: 8,
                            color: ModuleGColors.ink,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${h.fromStatus.label} → ${h.toStatus.label}',
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                if (h.reason != null &&
                                    h.reason!.trim().isNotEmpty)
                                  Text(
                                    h.reason!,
                                    style: ModuleGTypography.metadata(),
                                  ),
                                Text(
                                  ModuleGDates.formatDateTime(h.createdAt),
                                  style: ModuleGTypography.metadata(),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                  .toList(),
            ),
          ),
      ],
    );
  }
}
