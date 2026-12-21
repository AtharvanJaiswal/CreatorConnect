import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../../profile/data/datasources/profile_remote_datasource.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/presentation/dialogs/discard_changes_dialog.dart';
import '../../../profile/presentation/widgets/studio_components.dart';
import '../../domain/entities/settings_entities.dart';
import '../controllers/settings_controllers.dart';
import '../widgets/settings_components.dart';

/// N04: Privacy and Visibility (SCR-050) Screen
class PrivacyVisibilityScreen extends ConsumerStatefulWidget {
  const PrivacyVisibilityScreen({super.key});

  @override
  ConsumerState<PrivacyVisibilityScreen> createState() =>
      _PrivacyVisibilityScreenState();
}

class _PrivacyVisibilityScreenState
    extends ConsumerState<PrivacyVisibilityScreen> {
  static const List<String> _visibilityLabels = ['Public', 'Unlisted', 'Private'];
  static const List<String> _visibilityValues = ['PUBLIC', 'UNLISTED', 'PRIVATE'];
  static const List<String> _messagingOptions = [
    'Everyone',
    'Verified Only',
    'Connections Only',
  ];

  late PrivacySettingsModel _committed;
  late PrivacySettingsModel _draft;
  int _committedVisIdx = 0;
  int _draftVisIdx = 0;
  bool _initialized = false;
  bool _isSaving = false;

  bool get _isDirty =>
      _draft.showInDiscovery != _committed.showInDiscovery ||
      _draft.showCommercialRates != _committed.showCommercialRates ||
      _draft.showOnlineStatus != _committed.showOnlineStatus ||
      _draft.whoCanMessage != _committed.whoCanMessage ||
      _draft.readReceipts != _committed.readReceipts ||
      _draftVisIdx != _committedVisIdx;

  Future<void> _handleBack() async {
    if (!_isDirty) {
      if (mounted) Navigator.of(context).pop();
      return;
    }
    final discard = await DiscardChangesDialog.show(context);
    if (discard && mounted) {
      Navigator.of(context).pop();
    }
  }

  Future<void> _save() async {
    if (_isSaving) return;
    setState(() => _isSaving = true);
    try {
      final visibilityValue = _visibilityValues[_draftVisIdx];
      final syncedDraft = _draft.copyWith(
        showInDiscovery: visibilityValue == 'PUBLIC' ? _draft.showInDiscovery : false,
      );

      // Sync privacy preferences (including backend /users/me/messaging-privacy)
      await ref
          .read(privacySettingsControllerProvider.notifier)
          .updateSettings(syncedDraft);

      // Sync supported profile visibility enum to active role endpoint
      if (_draftVisIdx != _committedVisIdx) {
        final role = await ProfileRepositoryImpl.instance.resolveActiveRole();
        final ds = ProfileRemoteDataSource();
        final payload = <String, dynamic>{'visibility': visibilityValue};
        switch (role) {
          case UserRole.creator:
            await ds.updateCreatorProfile(payload);
            break;
          case UserRole.professional:
            await ds.updateProfessionalProfile(payload);
            break;
          case UserRole.brand:
            await ds.updateBrandProfile(payload);
            break;
          case UserRole.podcaster:
            await ds.updatePodcasterProfile(payload);
            break;
        }
      }

      if (!mounted) return;
      setState(() {
        _committed = syncedDraft;
        _draft = syncedDraft;
        _committedVisIdx = _draftVisIdx;
        _isSaving = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Privacy settings saved.')),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(e, operation: 'settings.privacy'),
          ),
          backgroundColor: StudioColors.error,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(privacySettingsControllerProvider);
    ref.listen<PrivacySettingsState>(privacySettingsControllerProvider, (prev, next) {
      if ((prev?.isLoading == true && !next.isLoading) && !_isDirty && mounted) {
        setState(() {
          _committed = next.settings;
          _draft = next.settings;
          _committedVisIdx = next.settings.showInDiscovery ? 0 : 2;
          _draftVisIdx = _committedVisIdx;
        });
      }
    });
    if (!_initialized) {
      _committed = state.settings;
      _draft = state.settings;
      _committedVisIdx = state.settings.showInDiscovery ? 0 : 2;
      _draftVisIdx = _committedVisIdx;
      _initialized = true;
    }

    return PopScope(
      canPop: !_isDirty,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleBack();
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.dark,
        child: Scaffold(
          backgroundColor: StudioColors.bgPrimary,
          body: SafeArea(
            child: Column(
              children: [
                StudioAppBar(
                  titleLeading: 'Privacy &',
                  titleItalic: 'Visibility',
                  onBack: _handleBack,
                ),
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const StudioSectionLabel('PROFILE VISIBILITY'),
                        const SizedBox(height: 8),
                        StudioCard(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              StudioSegmentedTabs(
                                labels: _visibilityLabels,
                                selectedIndex: _draftVisIdx,
                                onChanged: (idx) {
                                  setState(() {
                                    _draftVisIdx = idx;
                                    _draft = _draft.copyWith(
                                      showInDiscovery: idx == 0,
                                    );
                                  });
                                },
                              ),
                              const SizedBox(height: 10),
                              Text(
                                switch (_draftVisIdx) {
                                  0 =>
                                    'Public: Visible in Discover search and recommendations.',
                                  1 =>
                                    'Unlisted: Accessible only via your direct profile link.',
                                  _ =>
                                    'Private: Hidden from public search and recommendations.',
                                },
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: StudioColors.textSecondary,
                                  height: 1.4,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 18),

                        // Discovery & Searchability (local app preferences)
                        SettingsGroupCard(
                          title: 'DISCOVERY & SEARCHABILITY',
                          children: [
                            SettingsSwitchTile(
                              title: 'Show Profile in Discovery',
                              subtitle:
                                  'Allow brands and creators to find your portfolio in search filters',
                              value: _draft.showInDiscovery,
                              onChanged: (val) {
                                setState(() {
                                  _draft = _draft.copyWith(showInDiscovery: val);
                                  _draftVisIdx = val ? 0 : 2;
                                });
                              },
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsSwitchTile(
                              title: 'Show Commercial Rates',
                              subtitle:
                                  'Display starting rates on your public profile card',
                              value: _draft.showCommercialRates,
                              onChanged: (val) {
                                setState(() {
                                  _draft =
                                      _draft.copyWith(showCommercialRates: val);
                                });
                              },
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsSwitchTile(
                              title: 'Show Online Presence',
                              subtitle:
                                  'Let active connections see when you are online',
                              value: _draft.showOnlineStatus,
                              onChanged: (val) {
                                setState(() {
                                  _draft =
                                      _draft.copyWith(showOnlineStatus: val);
                                });
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),

                        // Messaging & Connections
                        SettingsGroupCard(
                          title: 'MESSAGING & CONNECTIONS',
                          children: [
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 8),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Who Can Message You',
                                    style: TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                      color: StudioColors.ink,
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: _messagingOptions.map((opt) {
                                      final selected =
                                          _draft.whoCanMessage == opt;
                                      return ChoiceChip(
                                        label: Text(opt),
                                        selected: selected,
                                        selectedColor: StudioColors.primary,
                                        backgroundColor: StudioColors.bgSecondary,
                                        labelStyle: TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: selected
                                              ? FontWeight.w800
                                              : FontWeight.w600,
                                          color: StudioColors.ink,
                                        ),
                                        side: BorderSide(
                                          color: selected
                                              ? StudioColors.ink
                                              : StudioColors.border,
                                        ),
                                        onSelected: (_) {
                                          setState(() {
                                            _draft = _draft.copyWith(
                                              whoCanMessage: opt,
                                            );
                                          });
                                        },
                                      );
                                    }).toList(),
                                  ),
                                ],
                              ),
                            ),
                            const Divider(
                              height: 1,
                              color: StudioColors.divider,
                            ),
                            SettingsSwitchTile(
                              title: 'Read Receipts',
                              subtitle:
                                  'Show read status when you open collaboration messages',
                              value: _draft.readReceipts,
                              onChanged: (val) {
                                setState(() {
                                  _draft = _draft.copyWith(readReceipts: val);
                                });
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),

                        // Escrow Protection Callout Card
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: StudioColors.bgSecondary,
                            borderRadius: BorderRadius.circular(AppRadii.card),
                            border: Border.all(color: StudioColors.border),
                          ),
                          child: const Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              StudioIconWell(icon: Icons.shield_outlined),
                              SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Escrow Protection Rule',
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w800,
                                        color: StudioColors.ink,
                                      ),
                                    ),
                                    SizedBox(height: 4),
                                    Text(
                                      'Turning off discovery does not affect your active contractual assignments or direct communications with current project collaborators.',
                                      style: TextStyle(
                                        fontSize: 13,
                                        color: StudioColors.textSecondary,
                                        height: 1.4,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),

                        StudioPrimaryButton(
                          label: 'Save Privacy Settings',
                          isLoading: _isSaving,
                          onPressed: _isDirty ? _save : null,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
