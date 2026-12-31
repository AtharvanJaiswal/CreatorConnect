import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../../escrow/presentation/widgets/project_escrow_quote_widget.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g11_deliver_work_screen.dart';
import 'g12_review_delivery_screen.dart';
import 'g13_project_completed_screen.dart';
import 'g14_open_dispute_screen.dart';
import 'g15_dispute_status_screen.dart';

final _releasingEscrowProvider = StateProvider.autoDispose.family<bool, String>(
  (ref, projectId) => false,
);

/// G10: Shared Authorized Project Workspace (Brand + Creator), Milestones & Escrow.
class G10ProjectWorkspaceScreen extends ConsumerWidget {
  final String projectId;
  final ModuleGProjectEntity? initialProject;

  const G10ProjectWorkspaceScreen({
    super.key,
    required this.projectId,
    this.initialProject,
  });

  ModuleGTagTone _deliverableTone(ModuleGDeliverableStatus status) {
    return switch (status) {
      ModuleGDeliverableStatus.approved => ModuleGTagTone.mint,
      ModuleGDeliverableStatus.submitted ||
      ModuleGDeliverableStatus.inReview =>
        ModuleGTagTone.yellow,
      ModuleGDeliverableStatus.revisionRequested => ModuleGTagTone.red,
      ModuleGDeliverableStatus.pending => ModuleGTagTone.gray,
    };
  }

  Future<void> _openAddMilestoneSheet(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
  ) async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final amountCtrl = TextEditingController(text: '0');
    DateTime dueDate = DateTime.now().add(const Duration(days: 7));
    bool submitting = false;
    String? err;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: SafeArea(
            top: false,
            child: Container(
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
              ),
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 18),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Add Milestone', style: ModuleGTypography.cardTitle()),
                  const SizedBox(height: 10),
                  TextField(
                    controller: titleCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Deliverable Title',
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: amountCtrl,
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(labelText: 'Amount (₹)'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: descCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextButton.icon(
                    onPressed: () async {
                      final d = await showDatePicker(
                        context: ctx,
                        initialDate: dueDate,
                        firstDate: DateTime.now(),
                        lastDate: DateTime.now().add(const Duration(days: 365)),
                      );
                      if (d != null) setModalState(() => dueDate = d);
                    },
                    icon: const Icon(Icons.event_outlined, size: 18),
                    label: Text('Due ${ModuleGDates.formatShortDate(dueDate)}'),
                  ),
                  if (err != null)
                    Text(
                      err!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: ModuleGColors.error,
                      ),
                    ),
                  const SizedBox(height: 10),
                  ModuleGPillButton(
                    label: 'Create Milestone',
                    fullWidth: true,
                    isLoading: submitting,
                    onPressed: submitting
                        ? null
                        : () async {
                            final title = titleCtrl.text.trim();
                            final rupees =
                                int.tryParse(amountCtrl.text.trim()) ?? -1;
                            if (title.isEmpty || rupees < 0) {
                              setModalState(
                                () => err = 'Enter title and valid amount.',
                              );
                              return;
                            }
                            setModalState(() => submitting = true);
                            try {
                              await ref
                                  .read(moduleGRemoteDataSourceProvider)
                                  .createMilestone(
                                    project.id,
                                    title: title,
                                    description: descCtrl.text,
                                    amountMinor:
                                        ModuleGMoney.rupeesToMinorUnits(rupees),
                                    dueDate: dueDate,
                                  );
                              ref.invalidate(projectDetailProvider(project.id));
                              if (ctx.mounted) Navigator.pop(ctx);
                            } catch (e) {
                              setModalState(() {
                                submitting = false;
                                err = AppErrorHandler.friendlyMessage(
                                  e,
                                  operation: 'module_g.createMilestone',
                                );
                              });
                            }
                          },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    titleCtrl.dispose();
    descCtrl.dispose();
    amountCtrl.dispose();
  }

  Future<void> _openFundEscrowSheet(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
    EscrowBalanceEntity? escrow, {
    Map<String, dynamic>? existingPendingIntent,
  }) async {
    final remainingMinor =
        (project.totalAmountMinor - (escrow?.balanceMinor ?? 0))
            .clamp(0, project.totalAmountMinor);
    final authoritativeMinor =
        remainingMinor > 0 ? remainingMinor : project.totalAmountMinor;
    final amountCtrl = TextEditingController(
      text: ModuleGMoney.minorUnitsToRupeesInt(authoritativeMinor).toString(),
    );
    final attemptIdempotencyKey =
        'pay-${project.id}-${DateTime.now().microsecondsSinceEpoch}';
    Map<String, dynamic>? activeIntent = existingPendingIntent;
    var loading = false;
    String? err;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final currentRupees = int.tryParse(amountCtrl.text.trim()) ?? 0;
          final currentMinor = ModuleGMoney.rupeesToMinorUnits(
            currentRupees > 0 ? currentRupees : 0,
          );
          final intentId = (activeIntent?['id'] ?? '').toString();

          return Padding(
            padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
            child: SafeArea(
              top: false,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxHeight: MediaQuery.sizeOf(ctx).height * 0.85,
                ),
                child: Container(
                  decoration: const BoxDecoration(
                    color: ModuleGColors.surface,
                    borderRadius: BorderRadius.vertical(
                      top: Radius.circular(26),
                    ),
                  ),
                  padding: const EdgeInsets.fromLTRB(18, 14, 18, 18),
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            activeIntent == null
                                ? 'Fund Simulated Escrow'
                                : 'Confirm Simulated Test Payment',
                            style: ModuleGTypography.cardTitle(),
                          ),
                        ),
                        const ModuleGTag(
                          label: 'SANDBOX TEST',
                          tone: ModuleGTagTone.yellow,
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: ModuleGColors.tintYellow,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: ModuleGColors.highlightBorder,
                          width: 1.2,
                        ),
                      ),
                      child: const Text(
                        'SIMULATED PAYMENT ONLY — NO REAL MONEY CHARGED. Persists a test PaymentIntent + double-entry sandbox escrow ledger transaction on the backend.',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: ModuleGColors.ink,
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    if (activeIntent == null) ...[
                      TextField(
                        controller: amountCtrl,
                        keyboardType: TextInputType.number,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        onChanged: (_) => setModalState(() {}),
                        decoration: InputDecoration(
                          labelText:
                              'Escrow Amount (₹) — Agreed max ${ModuleGMoney.formatMinorUnits(authoritativeMinor, currency: project.currency)}',
                          prefixText: '₹ ',
                        ),
                      ),
                      const SizedBox(height: 8),
                      ProjectEscrowQuoteWidget(
                        amountPaise: currentMinor,
                        currency: project.currency,
                        showBrandView: true,
                      ),
                    ] else ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: ModuleGColors.bgSecondary,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Intent ID: $intentId',
                              style: ModuleGTypography.mono(fontSize: 11),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Amount: ${ModuleGMoney.formatMinorUnits((activeIntent!['amount'] as num?)?.toInt() ?? currentMinor, currency: project.currency)}',
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w900,
                                color: ModuleGColors.ink,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'Status: ${activeIntent!['status'] ?? 'REQUIRES_PAYMENT_METHOD'} · Provider: SANDBOX_MOCK',
                              style: ModuleGTypography.metadata(),
                            ),
                          ],
                        ),
                      ),
                    ],
                    if (err != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        err!,
                        style: const TextStyle(
                          fontSize: 12,
                          color: ModuleGColors.error,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    if (activeIntent == null)
                      ModuleGPillButton(
                        label: '1. Create Simulated Intent →',
                        fullWidth: true,
                        isLoading: loading,
                        onPressed: loading
                            ? null
                            : () async {
                                final rupees =
                                    int.tryParse(amountCtrl.text.trim()) ?? 0;
                                final minor =
                                    ModuleGMoney.rupeesToMinorUnits(rupees);
                                if (minor <= 0 || minor > authoritativeMinor) {
                                  setModalState(
                                    () => err =
                                        'Enter an amount between ₹1 and ${ModuleGMoney.formatMinorUnits(authoritativeMinor, currency: project.currency)}.',
                                  );
                                  return;
                                }
                                setModalState(() {
                                  loading = true;
                                  err = null;
                                });
                                try {
                                  final ds = ref.read(
                                    moduleGRemoteDataSourceProvider,
                                  );
                                  final intent = await ds.createPaymentIntent(
                                    projectId: project.id,
                                    amountMinor: minor,
                                    currency: project.currency,
                                    idempotencyKey: attemptIdempotencyKey,
                                  );
                                  final userId = ref
                                      .read(moduleGRoleContextProvider)
                                      .valueOrNull
                                      ?.userId;
                                  await ref
                                      .read(moduleGLocalDataSourceProvider)
                                      .saveSimulatedPaymentReceipt(
                                    project.id,
                                    {
                                      ...intent,
                                      'kind': 'ESCROW_INTENT',
                                      'isSimulated': true,
                                      'recordedAt':
                                          DateTime.now().toUtc().toIso8601String(),
                                    },
                                    userId: userId,
                                  );
                                  ref.invalidate(
                                    projectSimulatedReceiptsProvider(project.id),
                                  );
                                  setModalState(() {
                                    loading = false;
                                    activeIntent = intent;
                                  });
                                } catch (e) {
                                  setModalState(() {
                                    loading = false;
                                    err = AppErrorHandler.friendlyMessage(
                                      e,
                                      operation: 'module_g.createPaymentIntent',
                                    );
                                  });
                                }
                              },
                      )
                    else
                      ModuleGPillButton(
                        label: '2. Confirm Simulated Test Payment →',
                        style: ModuleGButtonStyle.primary,
                        fullWidth: true,
                        isLoading: loading,
                        onPressed: loading || intentId.isEmpty
                            ? null
                            : () async {
                                setModalState(() {
                                  loading = true;
                                  err = null;
                                });
                                try {
                                  final ds = ref.read(
                                    moduleGRemoteDataSourceProvider,
                                  );
                                  final suffix = intentId.length >= 8
                                      ? intentId.substring(0, 8)
                                      : intentId;
                                  final confirmed =
                                      await ds.confirmPaymentIntent(
                                    intentId,
                                    providerPaymentId:
                                        'sim_mock_${suffix}_${DateTime.now().millisecondsSinceEpoch}',
                                  );
                                  final userId = ref
                                      .read(moduleGRoleContextProvider)
                                      .valueOrNull
                                      ?.userId;
                                  await ref
                                      .read(moduleGLocalDataSourceProvider)
                                      .saveSimulatedPaymentReceipt(
                                    project.id,
                                    {
                                      ...confirmed,
                                      'kind': 'ESCROW_CONFIRMED',
                                      'status':
                                          confirmed['status'] ?? 'SUCCEEDED',
                                      'isSimulated': true,
                                      'recordedAt':
                                          DateTime.now().toUtc().toIso8601String(),
                                    },
                                    userId: userId,
                                  );
                                  ref.invalidate(
                                    projectEscrowProvider(project.id),
                                  );
                                  ref.invalidate(
                                    projectSimulatedReceiptsProvider(project.id),
                                  );
                                  if (ctx.mounted) {
                                    Navigator.pop(ctx);
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Simulated escrow payment confirmed & recorded in ledger (No real money charged).',
                                        ),
                                      ),
                                    );
                                  }
                                } catch (e) {
                                  setModalState(() {
                                    loading = false;
                                    err = AppErrorHandler.friendlyMessage(
                                      e,
                                      operation: 'module_g.confirmPaymentIntent',
                                    );
                                  });
                                }
                              },
                      ),
                  ],
                ),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
    amountCtrl.dispose();
  }

  Future<void> _releaseEscrow(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
    bool allDeliverablesApproved,
  ) async {
    if (!allDeliverablesApproved) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Payment not eligible yet: all project deliverables must be approved first.',
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
      return;
    }

    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ModuleGColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        title: const Text(
          'Release Simulated Escrow?',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
        ),
        content: const Text(
          'Moves funded sandbox escrow to the creator payable ledger. This is a simulated test transaction; external bank payout requires backend payout APIs.',
          style: TextStyle(fontSize: 13, height: 1.4),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: ModuleGColors.primary,
              foregroundColor: ModuleGColors.ink,
            ),
            child: const Text('Release (Simulated)'),
          ),
        ],
      ),
    );
    if (confirm != true || !context.mounted) return;
    if (ref.read(_releasingEscrowProvider(project.id))) return;
    ref.read(_releasingEscrowProvider(project.id).notifier).state = true;

    try {
      final res = await ref
          .read(moduleGRemoteDataSourceProvider)
          .releaseProjectEscrow(project.id);
      final userId = ref.read(moduleGRoleContextProvider).valueOrNull?.userId;
      await ref.read(moduleGLocalDataSourceProvider).saveSimulatedPaymentReceipt(
        project.id,
        {
          'id': 'rel-${project.id}-${DateTime.now().millisecondsSinceEpoch}',
          'kind': 'ESCROW_RELEASED',
          'status': 'TEST_PAYMENT_SUCCEEDED',
          'amount': res.releasedAmountMinor,
          'currency': res.currency,
          'isSimulated': true,
          'recordedAt': DateTime.now().toUtc().toIso8601String(),
        },
        userId: userId,
      );
      ref.invalidate(projectEscrowProvider(project.id));
      ref.invalidate(projectSimulatedReceiptsProvider(project.id));
      ref.invalidate(projectDetailProvider(project.id));
      ref.invalidate(myProjectsProvider);
      ref.invalidate(assignmentDetailProvider(project.assignmentId));
      ref.invalidate(brandMyBriefsProvider);
      ref.invalidate(moduleGMyApplicationsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Simulated release recorded (${ModuleGMoney.formatMinorUnits(res.releasedAmountMinor, currency: res.currency)}) to creator payable ledger.',
            ),
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.releaseEscrow',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    } finally {
      ref.read(_releasingEscrowProvider(project.id).notifier).state = false;
    }
  }

  Future<void> _requestCancellationSheet(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
  ) async {
    final reasonCtrl = TextEditingController();
    String? err;
    var submitting = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: SafeArea(
            top: false,
            child: Container(
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
              ),
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 18),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Request Mutual Cancellation',
                    style: ModuleGTypography.cardTitle(),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Both brand and talent must agree before cancelling an active project.',
                    style: ModuleGTypography.metadata(),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: reasonCtrl,
                    maxLines: 3,
                    decoration: InputDecoration(
                      hintText: 'Reason for requesting cancellation…',
                      errorText: err,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ModuleGPillButton(
                    label: 'Send Cancellation Request',
                    style: ModuleGButtonStyle.danger,
                    fullWidth: true,
                    isLoading: submitting,
                    onPressed: submitting
                        ? null
                        : () async {
                            if (reasonCtrl.text.trim().isEmpty) {
                              setModalState(
                                () => err = 'Cancellation reason is required.',
                              );
                              return;
                            }
                            setModalState(() => submitting = true);
                            try {
                              await ref
                                  .read(moduleGRemoteDataSourceProvider)
                                  .requestProjectCancellation(
                                    project.id,
                                    reason: reasonCtrl.text,
                                  );
                              ref.invalidate(
                                projectCancellationsProvider(project.id),
                              );
                              if (ctx.mounted) Navigator.pop(ctx);
                            } catch (e) {
                              setModalState(() {
                                submitting = false;
                                err = AppErrorHandler.friendlyMessage(
                                  e,
                                  operation: 'module_g.requestCancellation',
                                );
                              });
                            }
                          },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    reasonCtrl.dispose();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final projectAsync = ref.watch(projectDetailProvider(projectId));
    final escrowAsync = ref.watch(projectEscrowProvider(projectId));
    final disputesAsync = ref.watch(projectDisputesProvider(projectId));
    final cancellationsAsync = ref.watch(
      projectCancellationsProvider(projectId),
    );
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;

    final project = projectAsync.valueOrNull ?? initialProject;
    final currentUserId = roleContext?.userId;
    final isClient =
        currentUserId != null && project != null && project.clientId == currentUserId;
    final isTalent =
        currentUserId != null && project != null && project.talentId == currentUserId;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Project',
              italicAccent: 'Workspace',
              actions: [
                if (project != null)
                  PopupMenuButton<String>(
                    icon: const Icon(Icons.more_horiz_rounded),
                    onSelected: (value) {
                      if (value == 'dispute') {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) =>
                                G14OpenDisputeScreen(project: project),
                          ),
                        );
                      } else if (value == 'cancel') {
                        _requestCancellationSheet(context, ref, project);
                      }
                    },
                    itemBuilder: (_) => [
                      if (project.status != ModuleGProjectStatus.cancelled &&
                          project.status != ModuleGProjectStatus.disputed)
                        const PopupMenuItem(
                          value: 'dispute',
                          child: Text('Open Dispute'),
                        ),
                      if (project.status == ModuleGProjectStatus.inProgress ||
                          project.status ==
                              ModuleGProjectStatus.revisionRequested)
                        const PopupMenuItem(
                          value: 'cancel',
                          child: Text('Request Cancellation'),
                        ),
                    ],
                  ),
              ],
            ),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                onRefresh: () async {
                  ref.invalidate(projectDetailProvider(projectId));
                  ref.invalidate(projectEscrowProvider(projectId));
                  ref.invalidate(projectDisputesProvider(projectId));
                  ref.invalidate(projectCancellationsProvider(projectId));
                },
                child: project == null
                    ? projectAsync.when(
                        loading: () => const ModuleGLoadingSkeleton(count: 3),
                        error: (_, __) => ModuleGErrorState(
                          message: 'Couldn\'t load project workspace.',
                          onRetry: () =>
                              ref.invalidate(projectDetailProvider(projectId)),
                        ),
                        data: (p) => _buildBody(
                          context,
                          ref,
                          p,
                          escrowAsync.valueOrNull,
                          disputesAsync.valueOrNull ?? const [],
                          cancellationsAsync.valueOrNull ?? const [],
                          currentUserId,
                          isClient,
                          isTalent,
                        ),
                      )
                    : _buildBody(
                        context,
                        ref,
                        project,
                        escrowAsync.valueOrNull,
                        disputesAsync.valueOrNull ?? const [],
                        cancellationsAsync.valueOrNull ?? const [],
                        currentUserId,
                        isClient,
                        isTalent,
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
    EscrowBalanceEntity? escrow,
    List<ModuleGDisputeEntity> disputes,
    List<ProjectCancellationEntity> cancellations,
    String? currentUserId,
    bool isClient,
    bool isTalent,
  ) {
    final openDispute = disputes.isNotEmpty ? disputes.first : null;
    final pendingCancel = cancellations.where((c) => c.status == 'PENDING');
    final receipts =
        ref.watch(projectSimulatedReceiptsProvider(project.id)).valueOrNull ??
            const <Map<String, dynamic>>[];
    final hasReleasedReceipt = receipts.any(
      (r) => r['kind'] == 'ESCROW_RELEASED',
    );
    final isEscrowRequired = project.totalAmountMinor > 0;
    final escrowBalance = escrow?.balanceMinor ?? 0;
    final isEscrowChecked = escrow != null;
    final isEscrowFunded = !isEscrowRequired ||
        escrowBalance > 0 ||
        hasReleasedReceipt ||
        project.status == ModuleGProjectStatus.completed ||
        project.status == ModuleGProjectStatus.approved;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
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
                      project.status.label.toUpperCase(),
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w900,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  CopyableReferenceChip(
                    referenceCode: project.assignmentReferenceCode,
                    onDark: true,
                  ),
                  const Spacer(),
                  Text(
                    project.totalAmountFormatted,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w900,
                      color: ModuleGColors.primary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                project.title,
                style: const TextStyle(
                  fontSize: 17.5,
                  fontWeight: FontWeight.w900,
                  color: ModuleGColors.bgPrimary,
                ),
              ),
              if (project.clientName != null || project.talentName != null) ...[
                const SizedBox(height: 10),
                Row(
                  children: [
                    UserAvatar(
                      imageUrl: isClient
                          ? project.talentAvatarUrl
                          : project.clientAvatarUrl,
                      name: isClient
                          ? (project.talentName ?? 'Creator')
                          : (project.clientName ?? 'Brand'),
                      radius: 15,
                      backgroundColor: const Color(0xFF2B2621),
                      textStyle: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: ModuleGColors.bgPrimary,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        isClient
                            ? 'Creator: ${project.talentName ?? 'Assigned Creator'}'
                            : 'Brand: ${project.clientName ?? 'Brand Partner'}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: Color(0xEEFAF6EF),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
              const SizedBox(height: 4),
              Text(
                'Started ${ModuleGDates.formatShortDate(project.startedAt)}',
                style: const TextStyle(
                  fontSize: 12,
                  color: Color(0xBBFAF6EF),
                ),
              ),
              const SizedBox(height: 14),
              ModuleGProgressTrack(
                totalSegments: 4,
                activeIndex: project.status.timelineStepIndex,
              ),
              const SizedBox(height: 6),
              const Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Selected', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                  Text('Working', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                  Text('Delivered', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                  Text('Done', style: TextStyle(fontSize: 10, color: Color(0xAAFAF6EF), fontWeight: FontWeight.w700)),
                ],
              ),
            ],
          ),
        ),

        if (openDispute != null)
          ModuleGCard(
            danger: true,
            child: Row(
              children: [
                const Icon(
                  Icons.gavel_rounded,
                  size: 18,
                  color: ModuleGColors.error,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Dispute ${openDispute.caseCode}: ${openDispute.status.label}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: ModuleGColors.ink,
                    ),
                  ),
                ),
                ModuleGPillButton(
                  label: 'Inspect',
                  style: ModuleGButtonStyle.outline,
                  compact: true,
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => G15DisputeStatusScreen(
                          disputeId: openDispute.id,
                          initialDispute: openDispute,
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),

        for (final cancel in pendingCancel)
          ModuleGCard(
            highlight: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const ModuleGTag(
                  label: 'CANCELLATION REQUESTED',
                  tone: ModuleGTagTone.warn,
                ),
                const SizedBox(height: 6),
                Text(cancel.reason, style: ModuleGTypography.body()),
                const SizedBox(height: 8),
                if (cancel.requestedById == currentUserId)
                  ModuleGPillButton(
                    label: 'Withdraw Request',
                    style: ModuleGButtonStyle.outline,
                    compact: true,
                    onPressed: () async {
                      await ref
                          .read(moduleGRemoteDataSourceProvider)
                          .withdrawProjectCancellation(project.id, cancel.id);
                      ref.invalidate(projectCancellationsProvider(project.id));
                    },
                  )
                else
                  Row(
                    children: [
                      Expanded(
                        child: ModuleGPillButton(
                          label: 'Decline',
                          style: ModuleGButtonStyle.outline,
                          compact: true,
                          onPressed: () async {
                            await ref
                                .read(moduleGRemoteDataSourceProvider)
                                .decideProjectCancellation(
                                  project.id,
                                  cancel.id,
                                  action: 'REJECT',
                                );
                            ref.invalidate(
                              projectCancellationsProvider(project.id),
                            );
                          },
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ModuleGPillButton(
                          label: 'Approve Cancel',
                          style: ModuleGButtonStyle.danger,
                          compact: true,
                          onPressed: () async {
                            await ref
                                .read(moduleGRemoteDataSourceProvider)
                                .decideProjectCancellation(
                                  project.id,
                                  cancel.id,
                                  action: 'APPROVE',
                                );
                            ref.invalidate(projectDetailProvider(project.id));
                            ref.invalidate(
                              projectCancellationsProvider(project.id),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),

        if (project.status != ModuleGProjectStatus.cancelled &&
            project.status != ModuleGProjectStatus.disputed &&
            project.status != ModuleGProjectStatus.completed &&
            project.status != ModuleGProjectStatus.approved) ...[
          if (!isEscrowChecked)
            ModuleGCard(
              child: Row(
                children: [
                  const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Checking escrow funding status…',
                      style: ModuleGTypography.metadata(),
                    ),
                  ),
                ],
              ),
            )
          else if (!isEscrowFunded)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: ModuleGColors.warningBg,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: ModuleGColors.warningBorder,
                  width: 1.5,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.account_balance_wallet_outlined,
                        size: 18,
                        color: ModuleGColors.warning,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          isClient
                              ? 'Fund Escrow Before Work Starts'
                              : 'Waiting for brand to fund escrow',
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w900,
                            color: ModuleGColors.ink,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    isClient
                        ? 'Deposit ${project.totalAmountFormatted} into escrow so the creator can start working and submit deliverables.'
                        : 'Deliverable submission is locked until the brand funds ${project.totalAmountFormatted} into project escrow.',
                    style: ModuleGTypography.body().copyWith(fontSize: 12.5),
                  ),
                  if (isClient) ...[
                    const SizedBox(height: 10),
                    ModuleGPillButton(
                      label: 'Fund Escrow to Start Project →',
                      style: ModuleGButtonStyle.primary,
                      compact: true,
                      fullWidth: true,
                      onPressed: () =>
                          _openFundEscrowSheet(context, ref, project, escrow),
                    ),
                  ],
                ],
              ),
            )
          else if (escrowBalance > 0)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              decoration: BoxDecoration(
                color: ModuleGColors.successBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: ModuleGColors.checkedRowBorder,
                  width: 1.5,
                ),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.verified_user_outlined,
                    size: 18,
                    color: ModuleGColors.success,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${escrow.balanceFormatted} Secured in Escrow — Safe to start work',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],

        if (project.status == ModuleGProjectStatus.completed ||
            project.status == ModuleGProjectStatus.approved)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: ModuleGPillButton(
              label: 'View Completion & Write Review →',
              style: ModuleGButtonStyle.primary,
              fullWidth: true,
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => G13ProjectCompletedScreen(
                      projectId: project.id,
                      initialProject: project,
                    ),
                  ),
                );
              },
            ),
          ),

        // Agreed Deliverables & Milestones
        Row(
          children: [
            Expanded(
              child: Text(
                'AGREED DELIVERABLES (${project.deliverables.length})',
                style: ModuleGTypography.sectionLabel(),
              ),
            ),
            if (isClient &&
                project.status != ModuleGProjectStatus.completed &&
                project.status != ModuleGProjectStatus.cancelled)
              TextButton.icon(
                onPressed: () => _openAddMilestoneSheet(context, ref, project),
                icon: const Icon(Icons.add_rounded, size: 16),
                label: const Text('Add Milestone'),
              ),
          ],
        ),
        const SizedBox(height: 6),
        if (project.deliverables.isEmpty)
          ModuleGCard(
            child: Text(
              'No milestones defined yet.',
              style: ModuleGTypography.metadata(),
            ),
          )
        else
          ...List.generate(project.deliverables.length, (i) {
            final d = project.deliverables[i];
            final canTalentDeliver = isTalent &&
                (d.status == ModuleGDeliverableStatus.pending ||
                    d.status == ModuleGDeliverableStatus.revisionRequested) &&
                project.status != ModuleGProjectStatus.disputed &&
                project.status != ModuleGProjectStatus.cancelled;
            final talentBlockedByUnfundedEscrow =
                canTalentDeliver && isEscrowChecked && !isEscrowFunded;
            final canClientReview = isClient &&
                (d.status == ModuleGDeliverableStatus.submitted ||
                    d.status == ModuleGDeliverableStatus.inReview) &&
                project.status != ModuleGProjectStatus.disputed;

            return ModuleGCard(
              highlight: d.status == ModuleGDeliverableStatus.submitted ||
                  d.status == ModuleGDeliverableStatus.inReview,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        '${i + 1}.',
                        style: ModuleGTypography.mono(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: ModuleGColors.ink,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          d.title,
                          style: const TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w900,
                            color: ModuleGColors.ink,
                          ),
                        ),
                      ),
                      ModuleGTag(
                        label: d.status.label,
                        tone: _deliverableTone(d.status),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    [
                      if (d.amountMinor > 0)
                        ModuleGMoney.formatMinorUnits(
                          d.amountMinor,
                          currency: project.currency,
                        ),
                      if (d.dueDate != null)
                        'Due ${ModuleGDates.formatShortDate(d.dueDate!)}',
                    ].join(' · '),
                    style: ModuleGTypography.metadata(),
                  ),
                  if (d.revisionNotes != null &&
                      d.revisionNotes!.trim().isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Revision feedback: ${d.revisionNotes!}',
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: ModuleGColors.error,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                  if (canTalentDeliver || canClientReview) ...[
                    const SizedBox(height: 10),
                    ModuleGPillButton(
                      label: canTalentDeliver
                          ? (talentBlockedByUnfundedEscrow
                              ? 'Waiting for Escrow Funding'
                              : (d.status ==
                                      ModuleGDeliverableStatus.revisionRequested
                                  ? 'Resubmit Work →'
                                  : 'Deliver Work →'))
                          : 'Review Delivery →',
                      style: talentBlockedByUnfundedEscrow
                          ? ModuleGButtonStyle.outline
                          : ModuleGButtonStyle.primary,
                      compact: true,
                      fullWidth: true,
                      onPressed: talentBlockedByUnfundedEscrow
                          ? null
                          : () {
                              if (canTalentDeliver) {
                                Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => G11DeliverWorkScreen(
                                      project: project,
                                      deliverable: d,
                                    ),
                                  ),
                                );
                              } else {
                                Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => G12ReviewDeliveryScreen(
                                      project: project,
                                      deliverable: d,
                                    ),
                                  ),
                                );
                              }
                            },
                    ),
                  ],
                ],
              ),
            );
          }),

        // Escrow & Payments section (strictly separated from deliverable status)
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: Text(
                'SIMULATED ESCROW & PAYMENTS',
                style: ModuleGTypography.sectionLabel(),
              ),
            ),
            const ModuleGTag(
              label: 'Sandbox Only',
              tone: ModuleGTagTone.yellow,
            ),
          ],
        ),
        const SizedBox(height: 6),
        Consumer(
          builder: (context, ref, _) {
            final receipts = ref
                    .watch(projectSimulatedReceiptsProvider(project.id))
                    .valueOrNull ??
                const <Map<String, dynamic>>[];
            final allApproved = project.deliverables.isNotEmpty &&
                project.deliverables.every(
                  (d) => d.status == ModuleGDeliverableStatus.approved,
                );
            final hasReleasedReceipt = receipts.any(
              (r) => r['kind'] == 'ESCROW_RELEASED',
            );
            final pendingIntent = receipts.cast<Map<String, dynamic>?>().firstWhere(
                  (r) =>
                      r != null &&
                      r['kind'] == 'ESCROW_INTENT' &&
                      (r['status'] ?? '') == 'REQUIRES_PAYMENT_METHOD' &&
                      !receipts.any(
                        (c) =>
                            c['kind'] == 'ESCROW_CONFIRMED' &&
                            c['id'] == r['id'],
                      ),
                  orElse: () => null,
                );

            final String eligibilityLabel;
            final ModuleGTagTone eligibilityTone;
            if (project.status == ModuleGProjectStatus.cancelled ||
                project.status == ModuleGProjectStatus.disputed) {
              eligibilityLabel = 'Blocked (${project.status.label})';
              eligibilityTone = ModuleGTagTone.red;
            } else if (hasReleasedReceipt ||
                (project.status == ModuleGProjectStatus.completed &&
                    (escrow?.balanceMinor ?? 0) == 0 &&
                    receipts.isNotEmpty)) {
              eligibilityLabel = 'Released to Creator Payable (Simulated)';
              eligibilityTone = ModuleGTagTone.mint;
            } else if (allApproved && (escrow?.balanceMinor ?? 0) > 0) {
              eligibilityLabel = 'Ready for Simulated Release';
              eligibilityTone = ModuleGTagTone.mint;
            } else if (allApproved) {
              eligibilityLabel = 'Work Approved — Fund Simulated Escrow';
              eligibilityTone = ModuleGTagTone.yellow;
            } else {
              eligibilityLabel = 'Not Eligible — Awaiting Deliverable Approval';
              eligibilityTone = ModuleGTagTone.gray;
            }

            return ModuleGCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ModuleGTag(label: eligibilityLabel, tone: eligibilityTone),
                  const SizedBox(height: 8),
                  Text(
                    escrow?.balanceFormatted ?? 'Checking…',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                      color: ModuleGColors.ink,
                    ),
                  ),
                  Text(
                    'Held in simulated project escrow (agreed total ${project.totalAmountFormatted})',
                    style: ModuleGTypography.metadata(),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    isTalent
                        ? 'Simulated escrow release credits Creator Payable in backend ledger (external payout API pending).'
                        : 'Simulated payments do not transfer real money.',
                    style: ModuleGTypography.metadata(),
                  ),
                  if (project.deliverables.any(
                    (d) =>
                        d.status == ModuleGDeliverableStatus.submitted ||
                        d.status == ModuleGDeliverableStatus.inReview,
                  )) ...[
                    const SizedBox(height: 6),
                    Text(
                      'If no dispute is raised, escrow may auto-release after the configured review window.',
                      style: ModuleGTypography.metadata(),
                    ),
                  ],
                  if (pendingIntent != null && isClient) ...[
                    const SizedBox(height: 10),
                    ModuleGPillButton(
                      label: 'Resume & Confirm Pending Test Payment →',
                      style: ModuleGButtonStyle.primary,
                      compact: true,
                      fullWidth: true,
                      onPressed: () => _openFundEscrowSheet(
                        context,
                        ref,
                        project,
                        escrow,
                        existingPendingIntent: pendingIntent,
                      ),
                    ),
                  ],
                  if (isClient) ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        if ((escrow?.balanceMinor ?? 0) <
                                project.totalAmountMinor &&
                            project.status != ModuleGProjectStatus.cancelled &&
                            project.status != ModuleGProjectStatus.disputed)
                          Expanded(
                            child: ModuleGPillButton(
                              label: 'Fund Escrow (Test)',
                              style: ModuleGButtonStyle.outline,
                              compact: true,
                              onPressed: () => _openFundEscrowSheet(
                                context,
                                ref,
                                project,
                                escrow,
                              ),
                            ),
                          ),
                        if ((escrow?.balanceMinor ?? 0) > 0 &&
                            project.status != ModuleGProjectStatus.cancelled &&
                            project.status != ModuleGProjectStatus.disputed) ...[
                          const SizedBox(width: 8),
                          Expanded(
                            child: Consumer(
                              builder: (ctx, buttonRef, _) {
                                final releasing = buttonRef.watch(
                                  _releasingEscrowProvider(project.id),
                                );
                                return ModuleGPillButton(
                                  label: releasing
                                      ? 'Releasing...'
                                      : allApproved
                                          ? 'Approve & Release'
                                          : 'Approve Work to Release',
                                  style: allApproved
                                      ? ModuleGButtonStyle.primary
                                      : ModuleGButtonStyle.outline,
                                  compact: true,
                                  onPressed: releasing
                                      ? null
                                      : () => _releaseEscrow(
                                            context,
                                            ref,
                                            project,
                                            allApproved,
                                          ),
                                );
                              },
                            ),
                          ),
                        ],
                      ],
                    ),
                  ],
                  if (receipts.isNotEmpty) ...[
                    const Divider(height: 18, color: ModuleGColors.divider),
                    Text(
                      'SESSION SIMULATED PAYMENT LOG (LOCAL)',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    for (final r in receipts.take(4))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${r['kind']} · ${r['status']}',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: ModuleGColors.ink,
                                ),
                              ),
                            ),
                            Text(
                              ModuleGMoney.formatMinorUnits(
                                (r['amount'] as num?)?.toInt() ?? 0,
                                currency: (r['currency'] as String? ??
                                        project.currency)
                                    .toUpperCase(),
                              ),
                              style: ModuleGTypography.mono(fontSize: 11.5),
                            ),
                          ],
                        ),
                      ),
                  ],
                ],
              ),
            );
          },
        ),

        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: ModuleGPillButton(
                label: 'Open Messages',
                style: ModuleGButtonStyle.outline,
                compact: true,
                onPressed: () =>
                    Navigator.pushNamed(context, '/conversations'),
              ),
            ),
            if (openDispute == null &&
                project.status != ModuleGProjectStatus.cancelled) ...[
              const SizedBox(width: 8),
              Expanded(
                child: ModuleGPillButton(
                  label: 'Open Dispute',
                  style: ModuleGButtonStyle.danger,
                  compact: true,
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => G14OpenDisputeScreen(project: project),
                      ),
                    );
                  },
                ),
              ),
            ],
          ],
        ),
      ],
    );
  }
}
