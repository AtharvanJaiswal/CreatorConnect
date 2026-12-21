import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../applications_invites/presentation/bottom_sheets/dlg_48_application_sent_sheet.dart';
import '../../../applications_invites/presentation/dialogs/dlg_51_already_applied_dialog.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../portfolio/data/datasources/portfolio_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../domain/entities/assignment_permissions.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g04b_my_applications_screen.dart';

/// G03-B / H01: Apply & Pitch to a Brand Paid Brief.
class G03BApplyPitchScreen extends ConsumerStatefulWidget {
  final AssignmentEntity assignment;

  const G03BApplyPitchScreen({super.key, required this.assignment});

  @override
  ConsumerState<G03BApplyPitchScreen> createState() =>
      _G03BApplyPitchScreenState();
}

class _G03BApplyPitchScreenState extends ConsumerState<G03BApplyPitchScreen> {
  final _quoteCtrl = TextEditingController();
  final _daysCtrl = TextEditingController();
  final _pitchCtrl = TextEditingController();

  List<PortfolioItem> _portfolioItems = const [];
  final Set<String> _selectedPortfolioIds = {};
  bool _includeSelectedPortfolioLinksInPitch = true;
  bool _loadingPortfolio = false;
  bool _isSubmitting = false;
  String? _formError;

  @override
  void initState() {
    super.initState();
    _pitchCtrl.addListener(() => setState(() {}));
    _loadPortfolioItems();
  }

  @override
  void dispose() {
    _quoteCtrl.dispose();
    _daysCtrl.dispose();
    _pitchCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadPortfolioItems() async {
    setState(() => _loadingPortfolio = true);
    try {
      final ctx = await ref.read(moduleGRoleContextProvider.future);
      if (ctx.userId.isNotEmpty) {
        final items = await PortfolioRemoteDataSource().getUserPortfolio(ctx.userId);
        if (mounted) {
          setState(() {
            _portfolioItems = items;
            _loadingPortfolio = false;
          });
          return;
        }
      }
    } catch (_) {}
    if (mounted) setState(() => _loadingPortfolio = false);
  }

  Future<void> _handleSubmit() async {
    setState(() => _formError = null);

    final roleAsync = ref.read(moduleGRoleContextProvider);
    final roleCtx = roleAsync.valueOrNull;
    final ownedIds = ref.read(brandOwnedAssignmentIdsProvider).valueOrNull;
    final perms = AssignmentPermissions.evaluate(
      isAuthLoading: roleAsync.isLoading,
      roleContext: roleCtx,
      assignment: widget.assignment,
      serverOwnedAssignmentIds: ownedIds,
    );
    if (perms.isOwner) {
      setState(() {
        _formError = 'You cannot apply to your own brand brief.';
      });
      return;
    }
    if (!perms.canApply) {
      setState(() {
        _formError = widget.assignment.isExpired
            ? 'This assignment deadline has passed.'
            : (widget.assignment.status != ModuleGAssignmentStatus.published
                ? 'Applications for this brief are closed.'
                : 'Only eligible Creator or Professional accounts can apply to paid briefs.');
      });
      return;
    }

    final quoteRupees = int.tryParse(_quoteCtrl.text.trim());
    if (quoteRupees == null || quoteRupees <= 0) {
      setState(() {
        _formError = 'Enter a positive quote amount in INR.';
      });
      return;
    }

    final daysText = _daysCtrl.text.trim();
    int? durationDays;
    if (daysText.isNotEmpty) {
      durationDays = int.tryParse(daysText);
      if (durationDays == null || durationDays < 1 || durationDays > 730) {
        setState(() {
          _formError = 'Turnaround must be a whole number of days (1–730).';
        });
        return;
      }
    }

    var pitch = _pitchCtrl.text.trim();
    if (pitch.length < 40) {
      setState(() {
        _formError =
            'Please write at least 40 characters explaining your pitch.';
      });
      return;
    }

    // Explicitly append chosen portfolio references to coverLetter only if user opted in,
    // because CreateApplicationInputSchema has no separate portfolioIds field.
    if (_includeSelectedPortfolioLinksInPitch &&
        _selectedPortfolioIds.isNotEmpty) {
      final selected = _portfolioItems
          .where((p) => _selectedPortfolioIds.contains(p.id))
          .toList();
      final lines = selected.map((p) {
        final ext = (p.externalUrl ?? '').trim();
        return ext.isNotEmpty ? '- ${p.title}: $ext' : '- ${p.title}';
      }).join('\n');
      if (lines.isNotEmpty) {
        pitch = '$pitch\n\nPortfolio References:\n$lines';
      }
    }

    if (pitch.length > 10000) {
      setState(() {
        _formError = 'Pitch exceeds the 10,000-character limit.';
      });
      return;
    }

    setState(() => _isSubmitting = true);
    try {
      final ds = ref.read(moduleGRemoteDataSourceProvider);
      await ds.applyToAssignment(
        widget.assignment.id,
        coverLetter: pitch,
        proposedRateMinor: ModuleGMoney.rupeesToMinorUnits(quoteRupees),
        currency: widget.assignment.currency,
        durationDays: durationDays,
      );

      // Refresh relevant state cleanly
      ref.invalidate(assignmentDetailProvider(widget.assignment.id));
      ref.read(moduleGMyApplicationsProvider.notifier).load();
      ref.read(assignmentDiscoveryProvider.notifier).fetchInitial();
      ref.read(homeDashboardProvider.notifier).loadDashboard('CREATOR');

      if (!mounted) return;
      setState(() => _isSubmitting = false);

      await Dlg48ApplicationSentSheet.show(
        context,
        brandName:
            widget.assignment.brand?.companyName ?? 'Brand Partner',
        onViewApplication: () {
          Navigator.pushReplacement(
            context,
            MaterialPageRoute(
              builder: (_) => const G04BMyApplicationsScreen(),
            ),
          );
        },
        onKeepBrowsing: () {
          Navigator.pop(context);
        },
      );
    } on DioException catch (e) {
      if (!mounted) return;
      final isTimeout = e.type == DioExceptionType.receiveTimeout ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.sendTimeout;
      var reconciledAlreadyApplied = e.response?.statusCode == 409;
      if (isTimeout && !reconciledAlreadyApplied) {
        try {
          final mine = await ref
              .read(moduleGRemoteDataSourceProvider)
              .getMyApplications(hydrateAssignments: false);
          reconciledAlreadyApplied = mine.any(
            (a) =>
                a.assignmentId == widget.assignment.id &&
                a.status != ModuleGApplicationStatus.withdrawn,
          );
          if (reconciledAlreadyApplied) {
            ref.invalidate(assignmentDetailProvider(widget.assignment.id));
            ref.read(moduleGMyApplicationsProvider.notifier).load();
          }
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() => _isSubmitting = false);
      if (reconciledAlreadyApplied) {
        await Dlg51AlreadyAppliedDialog.show(
          context,
          assignmentTitle: widget.assignment.title,
          brandName:
              widget.assignment.brand?.companyName ?? 'Brand Partner',
          onViewApplication: () {
            Navigator.pushReplacement(
              context,
              MaterialPageRoute(
                builder: (_) => const G04BMyApplicationsScreen(),
              ),
            );
          },
        );
        return;
      }
      setState(() {
        _formError = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.apply',
        );
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _formError = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.apply',
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final brandName = (widget.assignment.brand?.companyName ?? '').trim();
    final displayBrand = brandName.isNotEmpty ? brandName : 'Brand Partner';

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Apply &',
              italicAccent: 'Pitch',
            ),
            const SizedBox(height: 6),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 2, 16, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Context Card
                    ModuleGCard(
                      highlight: true,
                      padding: const EdgeInsets.all(13),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'APPLYING TO BRAND PAID BRIEF',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '$displayBrand · ${widget.assignment.title}',
                            style: ModuleGTypography.cardTitle(),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Budget: ${widget.assignment.budgetFormatted} · Due ${ModuleGDates.formatShortDate(widget.assignment.deadline)}',
                            style: ModuleGTypography.metadata().copyWith(
                              color: ModuleGColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),

                    // Quote & Turnaround responsive row
                    LayoutBuilder(
                      builder: (context, constraints) {
                        final stack = constraints.maxWidth < 330;
                        final quoteField = Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Your Quote (${widget.assignment.currency})',
                              style: ModuleGTypography.fieldLabel(),
                            ),
                            const SizedBox(height: 5),
                            TextField(
                              controller: _quoteCtrl,
                              keyboardType: TextInputType.number,
                              decoration: _inputDecoration(
                                hintText: 'e.g. 12000',
                                prefixText:
                                    '${ModuleGMoney.currencySymbol(widget.assignment.currency)} ',
                              ),
                            ),
                          ],
                        );
                        final daysField = Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Turnaround (Days)',
                              style: ModuleGTypography.fieldLabel(),
                            ),
                            const SizedBox(height: 5),
                            TextField(
                              controller: _daysCtrl,
                              keyboardType: TextInputType.number,
                              decoration: _inputDecoration(
                                hintText: 'e.g. 5',
                                suffixText: 'days',
                              ),
                            ),
                          ],
                        );
                        if (stack) {
                          return Column(
                            children: [
                              quoteField,
                              const SizedBox(height: 12),
                              daysField,
                            ],
                          );
                        }
                        return Row(
                          children: [
                            Expanded(child: quoteField),
                            const SizedBox(width: 10),
                            Expanded(child: daysField),
                          ],
                        );
                      },
                    ),
                    const SizedBox(height: 14),

                    // Pitch / Concept Note
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Pitch / Concept Note',
                          style: ModuleGTypography.fieldLabel(),
                        ),
                        Text(
                          '${_pitchCtrl.text.trim().length} / 40+ chars',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: _pitchCtrl.text.trim().length >= 40
                                ? ModuleGColors.success
                                : ModuleGColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    TextField(
                      controller: _pitchCtrl,
                      maxLines: 5,
                      maxLength: 10000,
                      decoration: _inputDecoration(
                        hintText:
                            'Share your relevant experience, concept angle, and delivery timeline…',
                      ),
                    ),
                    const SizedBox(height: 10),

                    // Portfolio Items (honest integration via cover letter references)
                    Text(
                      'Portfolio Samples',
                      style: ModuleGTypography.fieldLabel(),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'The application API stores your cover letter text. Selected portfolio items are explicitly appended as references inside your pitch.',
                      style: ModuleGTypography.metadata(),
                    ),
                    const SizedBox(height: 8),
                    if (_loadingPortfolio)
                      const LinearProgressIndicator(
                        color: ModuleGColors.primary,
                        backgroundColor: ModuleGColors.border,
                      )
                    else if (_portfolioItems.isEmpty)
                      ModuleGCard(
                        padding: const EdgeInsets.all(12),
                        child: Text(
                          'No portfolio items on your profile yet. You can add samples from Portfolio anytime.',
                          style: ModuleGTypography.metadata(),
                        ),
                      )
                    else ...[
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: _portfolioItems.map((item) {
                          final selected =
                              _selectedPortfolioIds.contains(item.id);
                          return ModuleGChip(
                            label: item.title,
                            yellowSelected: selected,
                            trailingIcon: selected ? Icons.check_rounded : null,
                            onTap: () {
                              setState(() {
                                if (selected) {
                                  _selectedPortfolioIds.remove(item.id);
                                } else {
                                  _selectedPortfolioIds.add(item.id);
                                }
                              });
                            },
                          );
                        }).toList(),
                      ),
                      if (_selectedPortfolioIds.isNotEmpty)
                        SwitchListTile.adaptive(
                          contentPadding: EdgeInsets.zero,
                          value: _includeSelectedPortfolioLinksInPitch,
                          activeTrackColor: ModuleGColors.success,
                          onChanged: (v) => setState(
                            () => _includeSelectedPortfolioLinksInPitch = v,
                          ),
                          title: const Text(
                            'Append selected references to pitch text',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                    ],

                    if (_formError != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: ModuleGColors.errorBg,
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(color: ModuleGColors.dangerBorder),
                        ),
                        child: Text(
                          _formError!,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.error,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),

            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                border: Border(top: BorderSide(color: ModuleGColors.divider)),
              ),
              child: ModuleGPillButton(
                label: 'Submit Proposal →',
                fullWidth: true,
                isLoading: _isSubmitting,
                onPressed: _isSubmitting ? null : _handleSubmit,
              ),
            ),
          ],
        ),
      ),
    );
  }

  InputDecoration _inputDecoration({
    required String hintText,
    String? prefixText,
    String? suffixText,
  }) {
    return InputDecoration(
      hintText: hintText,
      prefixText: prefixText,
      suffixText: suffixText,
      filled: true,
      fillColor: ModuleGColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.border, width: 1.5),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.border, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.ink, width: 1.5),
      ),
    );
  }
}
