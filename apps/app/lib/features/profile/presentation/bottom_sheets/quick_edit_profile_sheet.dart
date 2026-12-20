import 'package:flutter/material.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/repositories/profile_repository.dart';
import '../dialogs/city_change_limit_dialog.dart';
import '../dialogs/discard_changes_dialog.dart';
import '../widgets/studio_components.dart';
import 'city_picker_sheet.dart';

/// ME-02: Quick Edit Profile Bottom Sheet
/// Triggered from "Edit Profile" on ME-01 (My Studio).
class QuickEditProfileSheet extends StatefulWidget {
  final BasicInfoData initialBasicInfo;
  final String email;
  final ProfileRepository repository;
  final VoidCallback? onOpenPersonalDetails;

  const QuickEditProfileSheet({
    super.key,
    required this.initialBasicInfo,
    required this.email,
    required this.repository,
    this.onOpenPersonalDetails,
  });

  static Future<bool?> show(
    BuildContext context, {
    required BasicInfoData initialBasicInfo,
    required String email,
    required ProfileRepository repository,
    VoidCallback? onOpenPersonalDetails,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => QuickEditProfileSheet(
        initialBasicInfo: initialBasicInfo,
        email: email,
        repository: repository,
        onOpenPersonalDetails: onOpenPersonalDetails,
      ),
    );
  }

  @override
  State<QuickEditProfileSheet> createState() => _QuickEditProfileSheetState();
}

class _QuickEditProfileSheetState extends State<QuickEditProfileSheet> {
  static const int _maxNameLength = 50;
  static const int _maxBioLength = 500;

  late final TextEditingController _nameController;
  late final TextEditingController _bioController;
  late String _city;
  late String _hubName;
  bool _isSaving = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(
      text: widget.initialBasicInfo.displayName,
    );
    _bioController = TextEditingController(text: widget.initialBasicInfo.bio);
    _city = widget.initialBasicInfo.city;
    _hubName = widget.initialBasicInfo.hubName;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _bioController.dispose();
    super.dispose();
  }

  bool get _isDirty {
    return _nameController.text.trim() !=
            widget.initialBasicInfo.displayName.trim() ||
        _bioController.text.trim() != widget.initialBasicInfo.bio.trim() ||
        _city.trim() != widget.initialBasicInfo.city.trim();
  }

  bool get _isCityLocked {
    final last = widget.initialBasicInfo.cityLastChangedAt;
    if (last == null) return false;
    return DateTime.now().difference(last).inDays < 30;
  }

  int get _daysRemaining {
    final last = widget.initialBasicInfo.cityLastChangedAt;
    if (last == null) return 0;
    return (30 - DateTime.now().difference(last).inDays).clamp(1, 30);
  }

  Future<void> _handleAttemptClose() async {
    if (_isSaving) return;
    if (_isDirty) {
      final discard = await DiscardChangesDialog.show(context);
      if (!discard || !mounted) return;
    }
    Navigator.of(context).pop(false);
  }

  Future<void> _pickCity() async {
    if (_isCityLocked && widget.initialBasicInfo.city.isNotEmpty) {
      await CityChangeLimitDialog.show(
        context,
        daysRemaining: _daysRemaining,
        unlockDate: widget.initialBasicInfo.cityLastChangedAt?.add(
          const Duration(days: 30),
        ),
      );
      return;
    }
    final picked = await CityPickerSheet.show(context, currentCity: _city);
    if (picked != null && mounted) {
      setState(() {
        _city = picked.city;
        _hubName = picked.hubName;
      });
    }
  }

  Future<void> _save() async {
    final name = _nameController.text.trim();
    final bio = _bioController.text.trim();
    if (name.isEmpty) {
      setState(() => _errorText = 'Display name is required.');
      return;
    }
    if (name.length > _maxNameLength || bio.length > _maxBioLength) {
      setState(
        () => _errorText = 'Please keep name and bio within character limits.',
      );
      return;
    }

    setState(() {
      _isSaving = true;
      _errorText = null;
    });

    try {
      final cityChanged = _city.trim() != widget.initialBasicInfo.city.trim();
      final updated = widget.initialBasicInfo.copyWith(
        displayName: name,
        bio: bio,
        city: _city.trim(),
        hubName: _hubName.trim(),
        cityLastChangedAt: cityChanged
            ? DateTime.now()
            : widget.initialBasicInfo.cityLastChangedAt,
      );
      await widget.repository.updateBasicInfo(updated);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSaving = false;
        _errorText = AppErrorHandler.friendlyMessage(
          e,
          operation: 'profile.quickEdit',
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final nameLen = _nameController.text.length;
    final bioLen = _bioController.text.length;

    return PopScope(
      canPop: !_isDirty && !_isSaving,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _handleAttemptClose();
        }
      },
      child: Padding(
        padding: EdgeInsets.only(bottom: bottomInset),
        child: SafeArea(
          top: false,
          child: Container(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * 0.88,
            ),
            decoration: const BoxDecoration(
              color: StudioColors.surface,
              borderRadius: BorderRadius.vertical(
                top: Radius.circular(StudioRadii.sheetTop),
              ),
            ),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(18, 10, 18, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 38,
                      height: 4,
                      decoration: BoxDecoration(
                        color: StudioColors.border,
                        borderRadius: BorderRadius.circular(StudioRadii.pill),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Quick Edit Profile',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -0.3,
                          color: StudioColors.ink,
                        ),
                      ),
                      StudioCircleIconButton(
                        icon: Icons.close_rounded,
                        tooltip: 'Close',
                        size: 32,
                        onTap: _handleAttemptClose,
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  if (_errorText != null) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      margin: const EdgeInsets.only(bottom: 12),
                      decoration: BoxDecoration(
                        color: StudioColors.errorBg,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        _errorText!,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: StudioColors.error,
                        ),
                      ),
                    ),
                  ],

                  // Display Name
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Display Name',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: StudioColors.ink,
                        ),
                      ),
                      Text(
                        '$nameLen/$_maxNameLength',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: nameLen > _maxNameLength
                              ? StudioColors.error
                              : StudioColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _nameController,
                    maxLength: _maxNameLength,
                    onChanged: (_) => setState(() {}),
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: StudioColors.ink,
                    ),
                    decoration: _inputDecoration('Your display name'),
                  ),
                  const SizedBox(height: 12),

                  // About / Bio
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'About / Bio',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: StudioColors.ink,
                        ),
                      ),
                      Text(
                        '$bioLen/$_maxBioLength',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: bioLen > _maxBioLength
                              ? StudioColors.error
                              : StudioColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _bioController,
                    maxLines: 3,
                    maxLength: _maxBioLength,
                    onChanged: (_) => setState(() {}),
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: StudioColors.ink,
                    ),
                    decoration: _inputDecoration('Tell brands & peers what you create'),
                  ),
                  const SizedBox(height: 12),

                  // City / Location
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'City / Location',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: StudioColors.ink,
                        ),
                      ),
                      if (_isCityLocked)
                        Text(
                          'Locked ($_daysRemaining d left)',
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: StudioColors.warning,
                          ),
                        )
                      else
                        const Text(
                          '1 change / 30d',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: StudioColors.warning,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  InkWell(
                    onTap: _pickCity,
                    borderRadius: BorderRadius.circular(StudioRadii.input),
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 12,
                      ),
                      decoration: BoxDecoration(
                        color: StudioColors.surface,
                        borderRadius: BorderRadius.circular(StudioRadii.input),
                        border: Border.all(
                          color: StudioColors.border,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.location_on_outlined,
                            size: 16,
                            color: StudioColors.textSecondary,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _city.isNotEmpty
                                  ? (_hubName.isNotEmpty
                                      ? '$_city · $_hubName'
                                      : _city)
                                  : 'Select your city',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w600,
                                color: _city.isNotEmpty
                                    ? StudioColors.ink
                                    : StudioColors.textMuted,
                              ),
                            ),
                          ),
                          const Icon(
                            Icons.chevron_right_rounded,
                            size: 18,
                            color: StudioColors.textMuted,
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),

                  // Locked Authentication Credentials Box
                  InkWell(
                    onTap: widget.onOpenPersonalDetails,
                    borderRadius: BorderRadius.circular(StudioRadii.input),
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: StudioColors.tintWarm,
                        borderRadius: BorderRadius.circular(StudioRadii.input),
                        border: Border.all(
                          color: StudioColors.border,
                          width: 1.5,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(
                            children: [
                              Icon(
                                Icons.lock_outline_rounded,
                                size: 14,
                                color: StudioColors.ink,
                              ),
                              SizedBox(width: 6),
                              Text(
                                'Locked Authentication Credentials',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  color: StudioColors.ink,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            widget.email.isNotEmpty
                                ? 'Email: ${widget.email}'
                                : 'Email: Not available',
                            style: const TextStyle(
                              fontSize: 11,
                              color: StudioColors.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          const Text(
                            'Managed in Settings → Personal Details (N02) with re-authentication.',
                            style: TextStyle(
                              fontSize: 10.5,
                              color: StudioColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  Row(
                    children: [
                      Expanded(
                        child: SizedBox(
                          height: 44,
                          child: OutlinedButton(
                            onPressed: _isSaving ? null : _handleAttemptClose,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: StudioColors.ink,
                              side: const BorderSide(
                                color: StudioColors.border,
                                width: 1.5,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(
                                  StudioRadii.pill,
                                ),
                              ),
                            ),
                            child: const Text(
                              'Cancel',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13,
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 2,
                        child: StudioPrimaryButton(
                          label: 'Save Changes',
                          height: 44,
                          isLoading: _isSaving,
                          onPressed: _isDirty ? _save : null,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(String hint) {
    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(color: StudioColors.textMuted, fontSize: 13),
      counterText: '',
      filled: true,
      fillColor: StudioColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(StudioRadii.input),
        borderSide: const BorderSide(color: StudioColors.border, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(StudioRadii.input),
        borderSide: const BorderSide(color: StudioColors.ink, width: 1.5),
      ),
    );
  }
}
