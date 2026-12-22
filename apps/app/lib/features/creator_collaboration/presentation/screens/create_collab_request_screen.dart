import 'dart:math';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../discovery/presentation/dialogs/pop_dialogs.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../data/datasources/creator_collab_remote_datasource.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';
import 'collab_detail_screen.dart';

class _DraftRoleEntry {
  final String? id;
  final TextEditingController titleCtrl;
  final TextEditingController descCtrl;
  int requiredCount;
  final int selectedCount;

  _DraftRoleEntry({
    this.id,
    String title = '',
    String description = '',
    this.requiredCount = 1,
    this.selectedCount = 0,
  }) : titleCtrl = TextEditingController(text: title),
       descCtrl = TextEditingController(text: description);

  void dispose() {
    titleCtrl.dispose();
    descCtrl.dispose();
  }
}

class _DraftMediaEntry {
  final String assetId;
  final String fileName;
  final String mediaType;
  final String? thumbnailUrl;

  const _DraftMediaEntry({
    required this.assetId,
    required this.fileName,
    required this.mediaType,
    this.thumbnailUrl,
  });
}

/// 6-step Composer + Edit screen for non-paid Creator Collaboration Requests.
class CreateCollabRequestScreen extends ConsumerStatefulWidget {
  final CollabRequestEntity? initialRequest;

  const CreateCollabRequestScreen({super.key, this.initialRequest});

  bool get isEditMode => initialRequest != null;

  @override
  ConsumerState<CreateCollabRequestScreen> createState() =>
      _CreateCollabRequestScreenState();
}

class _CreateCollabRequestScreenState
    extends ConsumerState<CreateCollabRequestScreen> {
  static const List<String> _stepTitles = [
    'The Idea',
    'Category & Skills',
    'Location & Mode',
    'Collaborators Needed',
    'Reference Media',
    'Review & Publish',
  ];

  int _step = 0;

  // Step 1: The Idea
  final _titleCtrl = TextEditingController();
  final _summaryCtrl = TextEditingController();
  final _goalCtrl = TextEditingController();
  final _deliverableCtrl = TextEditingController();

  // Step 2: Category, Skills, Vibes
  String? _selectedCategoryId;
  final List<String> _selectedSkillIds = [];
  final _vibeCtrl = TextEditingController();
  final List<String> _vibeTags = [];

  // Step 3: Location & Mode
  CollabWorkMode _workMode = CollabWorkMode.remote;
  final _countryCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _timezoneCtrl = TextEditingController();
  DateTime? _deadline;

  // Step 4: Roles (1-5)
  final List<_DraftRoleEntry> _roles = [];

  // Step 5: Reference Media (0-5)
  final List<_DraftMediaEntry> _media = [];
  bool _isUploadingMedia = false;
  double _uploadProgress = 0;
  CancelToken? _uploadCancel;

  // Edit CAS & Create Idempotency
  late int _version;
  bool _isSubmitting = false;
  String? _errorBanner;
  bool _hasVersionConflict = false;
  String? _pendingIdempotencyKey;
  String? _lastPayloadFingerprint;

  @override
  void initState() {
    super.initState();
    final existing = widget.initialRequest;
    _version = existing?.version ?? 1;
    if (existing != null) {
      _titleCtrl.text = existing.title;
      _summaryCtrl.text = existing.summary;
      _goalCtrl.text = existing.collaborationGoal;
      _deliverableCtrl.text = existing.deliverableSummary ?? '';
      _selectedCategoryId = existing.category?.id;
      _selectedSkillIds.addAll(existing.skills.map((s) => s.id));
      _vibeTags.addAll(existing.vibeTags);
      _workMode = existing.workMode == CollabWorkMode.unknown
          ? CollabWorkMode.remote
          : existing.workMode;
      _countryCtrl.text = existing.countryCode ?? '';
      _cityCtrl.text = existing.city ?? '';
      _timezoneCtrl.text = existing.timezone ?? '';
      _deadline = existing.responseDeadline;
      for (final r in existing.roles) {
        _roles.add(
          _DraftRoleEntry(
            id: r.id,
            title: r.roleTitle,
            description: r.description ?? '',
            requiredCount: r.requiredCount,
            selectedCount: r.selectedCount,
          ),
        );
      }
      for (final m in existing.media) {
        _media.add(
          _DraftMediaEntry(
            assetId: m.mediaAssetId,
            fileName: m.originalName,
            mediaType: m.mediaType,
            thumbnailUrl: m.thumbnailUrl,
          ),
        );
      }
    }
    if (_roles.isEmpty) {
      _roles.add(_DraftRoleEntry(requiredCount: 1));
    }
  }

  @override
  void dispose() {
    _uploadCancel?.cancel();
    _titleCtrl.dispose();
    _summaryCtrl.dispose();
    _goalCtrl.dispose();
    _deliverableCtrl.dispose();
    _vibeCtrl.dispose();
    _countryCtrl.dispose();
    _cityCtrl.dispose();
    _timezoneCtrl.dispose();
    for (final r in _roles) {
      r.dispose();
    }
    super.dispose();
  }

  String _generateUuidV4() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    String hex(int n) => n.toRadixString(16).padLeft(2, '0');
    final b = bytes.map(hex).join();
    return '${b.substring(0, 8)}-${b.substring(8, 12)}-${b.substring(12, 16)}-${b.substring(16, 20)}-${b.substring(20)}';
  }

  String? _validateStep(int step) {
    switch (step) {
      case 0:
        final title = _titleCtrl.text.trim();
        final summary = _summaryCtrl.text.trim();
        final goal = _goalCtrl.text.trim();
        final deliverables = _deliverableCtrl.text.trim();
        if (title.length < 5 || title.length > 160) {
          return 'Title must be between 5 and 160 characters.';
        }
        if (summary.length < 20 || summary.length > 5000) {
          return 'Description must be between 20 and 5000 characters.';
        }
        if (goal.length < 5 || goal.length > 240) {
          return 'Collaboration goal must be between 5 and 240 characters.';
        }
        if (deliverables.length > 2000) {
          return 'Deliverables summary cannot exceed 2000 characters.';
        }
        return null;
      case 1:
        if (_selectedSkillIds.length > 10) {
          return 'You can select up to 10 skills.';
        }
        if (_vibeTags.length > 8) {
          return 'You can add up to 8 vibe tags.';
        }
        return null;
      case 2:
        final country = _countryCtrl.text.trim().toUpperCase();
        final city = _cityCtrl.text.trim();
        if (country.isNotEmpty && !RegExp(r'^[A-Z]{2}$').hasMatch(country)) {
          return 'Country code must be a 2-letter ISO code (e.g. IN, US).';
        }
        if (_workMode == CollabWorkMode.inPerson &&
            (country.length != 2 || city.length < 2)) {
          return 'In-person collaborations require both City and 2-letter Country code.';
        }
        if (_workMode == CollabWorkMode.hybrid && city.length < 2) {
          return 'Hybrid collaborations require a City.';
        }
        if (city.isNotEmpty && (city.length < 2 || city.length > 100)) {
          return 'City must be between 2 and 100 characters.';
        }
        if (_deadline != null && !_deadline!.isAfter(DateTime.now().toUtc())) {
          return 'Response deadline must be in the future.';
        }
        return null;
      case 3:
        if (_roles.isEmpty || _roles.length > 5) {
          return 'Add between 1 and 5 collaborator roles.';
        }
        for (var i = 0; i < _roles.length; i++) {
          final r = _roles[i];
          final t = r.titleCtrl.text.trim();
          final d = r.descCtrl.text.trim();
          if (t.length < 2 || t.length > 100) {
            return 'Role #${i + 1} title must be between 2 and 100 characters.';
          }
          if (d.length > 500) {
            return 'Role #${i + 1} description cannot exceed 500 characters.';
          }
          if (r.requiredCount < 1 || r.requiredCount > 20) {
            return 'Role #${i + 1} count must be between 1 and 20.';
          }
          if (r.requiredCount < r.selectedCount) {
            return 'Role "${r.titleCtrl.text}" already has ${r.selectedCount} selected collaborator(s).';
          }
        }
        return null;
      default:
        if (_media.length > 5) {
          return 'Maximum 5 reference media items allowed.';
        }
        return null;
    }
  }

  void _nextStep() {
    final err = _validateStep(_step);
    if (err != null) {
      setState(() => _errorBanner = err);
      return;
    }
    setState(() {
      _errorBanner = null;
      if (_step < _stepTitles.length - 1) _step++;
    });
  }

  void _prevStep() {
    setState(() {
      _errorBanner = null;
      if (_step > 0) _step--;
    });
  }

  void _addVibeTag() {
    final clean = _vibeCtrl.text
        .trim()
        .toLowerCase()
        .replaceAll(RegExp(r'\s+'), '-');
    if (clean.isEmpty) return;
    if (clean.length < 2 || clean.length > 32) {
      setState(() => _errorBanner = 'Each vibe tag must be 2–32 characters.');
      return;
    }
    if (_vibeTags.length >= 8) {
      setState(() => _errorBanner = 'Maximum 8 vibe tags allowed.');
      return;
    }
    if (!_vibeTags.contains(clean)) {
      setState(() {
        _vibeTags.add(clean);
        _vibeCtrl.clear();
        _errorBanner = null;
      });
    }
  }

  Future<void> _autofillLocationWithConsent() async {
    final granted = await PopDialogs.showLocationPrimer(context);
    if (granted != true || !mounted) return;
    final dashboard = ref.read(homeDashboardProvider);
    final savedCity = dashboard.city.trim();
    if (savedCity.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'No saved city found on your profile yet. Please enter your city manually.',
          ),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }
    setState(() {
      _cityCtrl.text = savedCity;
      _errorBanner = null;
    });
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final initial = _deadline?.toLocal() ?? now.add(const Duration(days: 7));
    final pickedDate = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(now)
          ? initial
          : now.add(const Duration(days: 1)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (pickedDate == null || !mounted) return;
    final pickedTime = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initial),
    );
    if (!mounted) return;
    final time = pickedTime ?? const TimeOfDay(hour: 18, minute: 0);
    final combinedLocal = DateTime(
      pickedDate.year,
      pickedDate.month,
      pickedDate.day,
      time.hour,
      time.minute,
    );
    if (!combinedLocal.isAfter(DateTime.now())) {
      setState(
        () => _errorBanner = 'Response deadline must be in the future.',
      );
      return;
    }
    setState(() {
      _deadline = combinedLocal.toUtc();
      _errorBanner = null;
    });
  }

  Future<void> _pickAndUploadMedia() async {
    if (_media.length >= 5 || _isUploadingMedia) return;
    final picked = await FilePicker.pickFiles(
      withData: true,
      type: FileType.custom,
      allowedExtensions: const ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'mp4'],
    );
    if (picked == null || picked.files.isEmpty) return;
    final file = picked.files.first;
    final bytes = file.bytes;
    if (bytes == null || bytes.isEmpty) {
      setState(() => _errorBanner = 'Could not read selected file bytes.');
      return;
    }

    final ext = (file.extension ?? '').toLowerCase();
    final (mime, mediaType) = switch (ext) {
      'png' => ('image/png', MediaType.image),
      'webp' => ('image/webp', MediaType.image),
      'jpg' || 'jpeg' => ('image/jpeg', MediaType.image),
      'mp4' => ('video/mp4', MediaType.video),
      _ => ('application/pdf', MediaType.document),
    };

    final token = CancelToken();
    _uploadCancel = token;
    setState(() {
      _isUploadingMedia = true;
      _uploadProgress = 0;
      _errorBanner = null;
    });

    try {
      final uploader = MediaUploadRemoteDataSource();
      final init = await uploader.initiateUpload(
        originalName: file.name,
        mimeType: mime,
        byteSize: bytes.length,
        mediaType: mediaType,
        purpose: 'COLLABORATION_ATTACHMENT',
      );
      final uploadId = (init['uploadId'] ?? '').toString();
      final assetId = (init['assetId'] ?? '').toString();
      final uploadUrl = (init['uploadUrl'] ?? '').toString();
      final headersRaw = init['requiredHeaders'] as Map?;
      final headers = headersRaw?.map(
        (k, v) => MapEntry(k.toString(), v.toString()),
      );

      await uploader.uploadBinaryBytes(
        uploadUrl: uploadUrl,
        bytes: Uint8List.fromList(bytes),
        mimeType: mime,
        requiredHeaders: headers,
        cancelToken: token,
        onProgress: (sent, total) {
          if (mounted && total > 0) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );
      await uploader.confirmUpload(uploadId);
      final asset = await uploader.pollUntilActive(assetId, cancelToken: token);

      if (!mounted) return;
      if (asset.status != MediaAssetStatus.active) {
        setState(() {
          _isUploadingMedia = false;
          _errorBanner =
              'Uploaded file could not be verified as active. Please try another file.';
        });
        return;
      }

      setState(() {
        _media.add(
          _DraftMediaEntry(
            assetId: asset.id,
            fileName: file.name,
            mediaType: mediaType.value,
            thumbnailUrl: asset.thumbnailUrl,
          ),
        );
        _isUploadingMedia = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isUploadingMedia = false;
        _errorBanner = AppErrorHandler.friendlyMessage(
          e,
          operation: 'creator_collaboration.referenceUpload',
        );
      });
    }
  }

  Future<void> _submit({bool publishNow = false}) async {
    if (_isSubmitting || _isUploadingMedia) return;
    for (var s = 0; s < 5; s++) {
      final err = _validateStep(s);
      if (err != null) {
        setState(() {
          _step = s;
          _errorBanner = err;
        });
        return;
      }
    }

    setState(() {
      _isSubmitting = true;
      _errorBanner = null;
      _hasVersionConflict = false;
    });

    final repo = ref.read(creatorCollabRepositoryProvider);
    final rolesPayload = _roles
        .map(
          (r) => CollabRoleInput(
            id: r.id,
            roleTitle: r.titleCtrl.text.trim(),
            description: r.descCtrl.text.trim().isEmpty
                ? null
                : r.descCtrl.text.trim(),
            requiredCount: r.requiredCount,
          ),
        )
        .toList();

    try {
      CollabRequestEntity saved;
      if (widget.isEditMode) {
        final input = UpdateCollabRequestInput(
          version: _version,
          title: _titleCtrl.text.trim(),
          summary: _summaryCtrl.text.trim(),
          collaborationGoal: _goalCtrl.text.trim(),
          deliverableSummary: _deliverableCtrl.text.trim(),
          categoryId: _selectedCategoryId,
          includeCategoryId: true,
          skillIds: _selectedSkillIds,
          vibeTags: _vibeTags,
          workMode: _workMode,
          countryCode: _countryCtrl.text.trim(),
          includeCountryCode: true,
          city: _cityCtrl.text.trim(),
          includeCity: true,
          timezone: _timezoneCtrl.text.trim(),
          includeTimezone: true,
          responseDeadline: _deadline,
          includeDeadline: true,
          roles: rolesPayload,
          mediaAssetIds: _media.map((m) => m.assetId).toList(),
        );
        saved = await repo.updateRequest(widget.initialRequest!.id, input);
      } else {
        final input = CreateCollabRequestInput(
          title: _titleCtrl.text.trim(),
          summary: _summaryCtrl.text.trim(),
          collaborationGoal: _goalCtrl.text.trim(),
          deliverableSummary: _deliverableCtrl.text.trim().isEmpty
              ? null
              : _deliverableCtrl.text.trim(),
          categoryId: _selectedCategoryId,
          skillIds: _selectedSkillIds,
          vibeTags: _vibeTags,
          workMode: _workMode,
          countryCode: _countryCtrl.text.trim().isEmpty
              ? null
              : _countryCtrl.text.trim(),
          city: _cityCtrl.text.trim().isEmpty ? null : _cityCtrl.text.trim(),
          timezone: _timezoneCtrl.text.trim().isEmpty
              ? null
              : _timezoneCtrl.text.trim(),
          responseDeadline: _deadline,
          roles: rolesPayload,
          mediaAssetIds: _media.map((m) => m.assetId).toList(),
          publishNow: publishNow,
        );
        final fingerprint = input.toJson().toString();
        if (_pendingIdempotencyKey == null ||
            _lastPayloadFingerprint != fingerprint) {
          _pendingIdempotencyKey = _generateUuidV4();
          _lastPayloadFingerprint = fingerprint;
        }
        saved = await repo.createRequest(
          input,
          idempotencyKey: _pendingIdempotencyKey,
        );
      }

      if (!mounted) return;
      ref.read(myCollabRequestsProvider.notifier).load();
      ref.read(collabDiscoveryProvider.notifier).upsertLocalRequest(saved);
      ref.invalidate(collabDetailProvider(saved.id));

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            widget.isEditMode
                ? 'Collaboration request updated.'
                : (publishNow
                      ? 'Collaboration request published!'
                      : 'Collaboration draft saved.'),
          ),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.pushReplacement(
        context,
        MaterialPageRoute<void>(
          builder: (_) =>
              CollabDetailScreen(requestId: saved.id, initialRequest: saved),
        ),
      );
    } on CollabApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _hasVersionConflict = e.isVersionConflict;
        _errorBanner = e.message;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _errorBanner = e.toString();
      });
    }
  }

  Future<void> _refreshVersionAfterConflict() async {
    if (!widget.isEditMode) return;
    try {
      final latest = await ref
          .read(creatorCollabRepositoryProvider)
          .getById(widget.initialRequest!.id);
      if (!mounted) return;
      setState(() {
        _version = latest.version;
        _hasVersionConflict = false;
        _errorBanner =
            'Synced latest server version (v${latest.version}). Review your edits and save again.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorBanner = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final roleContextAsync = ref.watch(moduleGRoleContextProvider);
    final roleContext = roleContextAsync.valueOrNull;
    final hasAccess = roleContext == null
        ? true
        : CollabRolePolicy.hasEligibleRole(
            roleContext.roles,
            roleContext.activeRole,
          );

    if (roleContextAsync.hasValue && !hasAccess) {
      return Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                const ModuleGAppBar(
                  leadingText: 'Creator',
                  italicAccent: 'Collab',
                ),
                const SizedBox(height: 24),
                const ModuleGEmptyState(
                  icon: Icons.lock_outline_rounded,
                  title: 'Creator, Pro, or Podcaster Role Required',
                  subtitle:
                      'Peer Creator Collaboration posts are reserved for Creator, Professional, and Podcaster accounts. Brands can create Paid Briefs from Collab Hub.',
                ),
              ],
            ),
          ),
        ),
      );
    }

    final categories =
        ref.watch(taxonomyCategoriesProvider).valueOrNull ??
        const <TaxonomyCategory>[];
    final skills =
        ref.watch(taxonomySkillsProvider).valueOrNull ??
        const <TaxonomySkill>[];

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: widget.isEditMode ? 'Edit' : 'Post',
              italicAccent: 'Collab',
              subtitle:
                  'Step ${_step + 1} of ${_stepTitles.length} · ${_stepTitles[_step]}',
              actions: [
                if (widget.isEditMode)
                  ModuleGTag(
                    label: 'v$_version',
                    tone: ModuleGTagTone.gray,
                  ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: (_step + 1) / _stepTitles.length,
                  minHeight: 5,
                  color: AppColors.primary,
                  backgroundColor: ModuleGColors.border,
                ),
              ),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_errorBanner != null) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: _hasVersionConflict
                              ? ModuleGColors.warningBg
                              : ModuleGColors.errorBg,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: _hasVersionConflict
                                ? ModuleGColors.warningBorder
                                : ModuleGColors.dangerBorder,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _errorBanner!,
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: _hasVersionConflict
                                    ? ModuleGColors.warning
                                    : ModuleGColors.error,
                              ),
                            ),
                            if (_hasVersionConflict) ...[
                              const SizedBox(height: 8),
                              OutlinedButton(
                                onPressed: _refreshVersionAfterConflict,
                                child: const Text(
                                  'Sync Latest Version',
                                  style: TextStyle(fontWeight: FontWeight.w800),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    switch (_step) {
                      0 => _buildStepIdea(),
                      1 => _buildStepCategorySkills(categories, skills),
                      2 => _buildStepLocationMode(),
                      3 => _buildStepRoles(),
                      4 => _buildStepMedia(),
                      _ => _buildStepReview(categories, skills),
                    },
                  ],
                ),
              ),
            ),
            SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                decoration: const BoxDecoration(
                  color: ModuleGColors.surface,
                  border: Border(top: BorderSide(color: ModuleGColors.border)),
                ),
                child: _step < _stepTitles.length - 1
                    ? Row(
                        children: [
                          if (_step > 0) ...[
                            Expanded(
                              child: ModuleGPillButton(
                                label: 'Back',
                                style: ModuleGButtonStyle.outline,
                                onPressed: _prevStep,
                              ),
                            ),
                            const SizedBox(width: 10),
                          ],
                          Expanded(
                            flex: 2,
                            child: ModuleGPillButton(
                              label: 'Continue',
                              style: ModuleGButtonStyle.primary,
                              onPressed: _nextStep,
                            ),
                          ),
                        ],
                      )
                    : widget.isEditMode
                    ? Row(
                        children: [
                          Expanded(
                            child: ModuleGPillButton(
                              label: 'Back',
                              style: ModuleGButtonStyle.outline,
                              onPressed: _isSubmitting ? null : _prevStep,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            flex: 2,
                            child: ModuleGPillButton(
                              label: 'Save Changes',
                              style: ModuleGButtonStyle.primary,
                              isLoading: _isSubmitting,
                              onPressed: _isSubmitting ? null : () => _submit(),
                            ),
                          ),
                        ],
                      )
                    : Row(
                        children: [
                          Expanded(
                            child: ModuleGPillButton(
                              label: 'Save Draft',
                              style: ModuleGButtonStyle.outline,
                              isLoading: _isSubmitting,
                              onPressed: _isSubmitting
                                  ? null
                                  : () => _submit(publishNow: false),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: ModuleGPillButton(
                              label: 'Publish Collaboration',
                              style: ModuleGButtonStyle.primary,
                              isLoading: _isSubmitting,
                              onPressed: _isSubmitting
                                  ? null
                                  : () => _submit(publishNow: true),
                            ),
                          ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStepIdea() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ModuleGCard(
          highlight: true,
          padding: const EdgeInsets.all(14),
          child: const Row(
            children: [
              Icon(Icons.handshake_outlined, color: ModuleGColors.ink),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Non-paid Creative Collaboration: build shared portfolios, reels, films, or podcast episodes together — no budgets or financial contracts.',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: ModuleGColors.ink,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Text('COLLABORATION TITLE', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        TextField(
          controller: _titleCtrl,
          maxLength: 160,
          decoration: _inputDeco(
            'e.g. Golden Hour Editorial Fashion Shoot',
          ),
        ),
        const SizedBox(height: 12),
        Text('COLLABORATION GOAL', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        TextField(
          controller: _goalCtrl,
          maxLength: 240,
          decoration: _inputDeco(
            'e.g. Create 3 vertical fashion lookbook reels for shared portfolios',
          ),
        ),
        const SizedBox(height: 12),
        Text('CREATIVE DESCRIPTION', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        TextField(
          controller: _summaryCtrl,
          maxLines: 5,
          maxLength: 5000,
          decoration: _inputDeco(
            'Describe the aesthetic, shoot concept, mutual credits, and timeline (min 20 chars)...',
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'SHARED DELIVERABLES (OPTIONAL)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: _deliverableCtrl,
          maxLines: 3,
          maxLength: 2000,
          decoration: _inputDeco(
            'e.g. Raw + color-graded clips, 10 retouched stills, co-authored reel tag',
          ),
        ),
      ],
    );
  }

  Widget _buildStepCategorySkills(
    List<TaxonomyCategory> categories,
    List<TaxonomySkill> skills,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('CATEGORY', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 8),
        if (categories.isEmpty)
          const Text(
            'Loading categories...',
            style: TextStyle(fontSize: 12.5, color: ModuleGColors.textMuted),
          )
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final cat in categories)
                ModuleGChip(
                  label: cat.name,
                  selected: _selectedCategoryId == cat.id,
                  onTap: () => setState(() {
                    _selectedCategoryId =
                        _selectedCategoryId == cat.id ? null : cat.id;
                  }),
                ),
            ],
          ),
        const SizedBox(height: 18),
        Text(
          'SKILLS (${_selectedSkillIds.length}/10)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 8),
        if (skills.isEmpty)
          const Text(
            'Loading skills...',
            style: TextStyle(fontSize: 12.5, color: ModuleGColors.textMuted),
          )
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final skill in skills)
                ModuleGChip(
                  label: skill.name,
                  selected: _selectedSkillIds.contains(skill.id),
                  onTap: () {
                    setState(() {
                      if (_selectedSkillIds.contains(skill.id)) {
                        _selectedSkillIds.remove(skill.id);
                      } else if (_selectedSkillIds.length < 10) {
                        _selectedSkillIds.add(skill.id);
                      } else {
                        _errorBanner = 'Maximum 10 skills allowed.';
                      }
                    });
                  },
                ),
            ],
          ),
        const SizedBox(height: 18),
        Text(
          'VIBE TAGS (${_vibeTags.length}/8)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _vibeCtrl,
                maxLength: 32,
                decoration: _inputDeco(
                  'e.g. editorial, film-grain',
                ).copyWith(counterText: ''),
                onSubmitted: (_) => _addVibeTag(),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              onPressed: _addVibeTag,
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 48),
                shape: const StadiumBorder(),
              ),
              child: const Text('Add'),
            ),
          ],
        ),
        if (_vibeTags.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final tag in _vibeTags)
                Chip(
                  label: Text('#$tag'),
                  onDeleted: () => setState(() => _vibeTags.remove(tag)),
                ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _buildStepLocationMode() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('WORK MODE', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final mode in const [
              CollabWorkMode.remote,
              CollabWorkMode.hybrid,
              CollabWorkMode.inPerson,
            ])
              ModuleGChip(
                label: mode.label,
                selected: _workMode == mode,
                onTap: () => setState(() {
                  _workMode = mode;
                  _errorBanner = null;
                }),
              ),
          ],
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              flex: 2,
              child: TextField(
                controller: _cityCtrl,
                decoration: _inputDeco(
                  _workMode == CollabWorkMode.remote
                      ? 'City (optional)'
                      : 'City (required)',
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _countryCtrl,
                maxLength: 2,
                textCapitalization: TextCapitalization.characters,
                decoration: _inputDeco(
                  _workMode == CollabWorkMode.inPerson
                      ? 'ISO (IN) *'
                      : 'ISO (IN)',
                ).copyWith(counterText: ''),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: _autofillLocationWithConsent,
            icon: const Icon(Icons.my_location_rounded, size: 16),
            label: const Text('Use saved profile city'),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'TIMEZONE (OPTIONAL)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: _timezoneCtrl,
          maxLength: 64,
          decoration: _inputDeco('e.g. Asia/Kolkata').copyWith(counterText: ''),
        ),
        const SizedBox(height: 14),
        Text(
          'RESPONSE DEADLINE (OPTIONAL)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _pickDeadline,
                icon: const Icon(Icons.event_outlined, size: 18),
                label: Text(
                  _deadline != null
                      ? ModuleGDates.formatDateTime(_deadline!)
                      : 'Select Deadline',
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 48),
                  shape: const StadiumBorder(),
                ),
              ),
            ),
            if (_deadline != null) ...[
              const SizedBox(width: 8),
              IconButton(
                tooltip: 'Clear deadline',
                onPressed: () => setState(() => _deadline = null),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ],
        ),
      ],
    );
  }

  Widget _buildStepRoles() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'ROLES NEEDED (${_roles.length}/5)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 8),
        for (var i = 0; i < _roles.length; i++)
          ModuleGCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Role #${i + 1}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                    if (_roles.length > 1 && _roles[i].selectedCount == 0)
                      IconButton(
                        tooltip: 'Remove role',
                        onPressed: () => setState(() {
                          final removed = _roles.removeAt(i);
                          removed.dispose();
                        }),
                        icon: const Icon(
                          Icons.delete_outline_rounded,
                          color: AppColors.error,
                          size: 20,
                        ),
                      ),
                  ],
                ),
                TextField(
                  controller: _roles[i].titleCtrl,
                  maxLength: 100,
                  decoration: _inputDeco(
                    'e.g. Photographer, Makeup Artist, Video Editor',
                  ).copyWith(counterText: ''),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _roles[i].descCtrl,
                  maxLines: 2,
                  maxLength: 500,
                  decoration: _inputDeco(
                    'Role responsibilities (optional)',
                  ).copyWith(counterText: ''),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Slots needed:',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed:
                          _roles[i].requiredCount >
                              max(1, _roles[i].selectedCount)
                          ? () => setState(() => _roles[i].requiredCount--)
                          : null,
                      icon: const Icon(Icons.remove_circle_outline_rounded),
                    ),
                    Text(
                      '${_roles[i].requiredCount}',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    IconButton(
                      onPressed: _roles[i].requiredCount < 20
                          ? () => setState(() => _roles[i].requiredCount++)
                          : null,
                      icon: const Icon(Icons.add_circle_outline_rounded),
                    ),
                  ],
                ),
              ],
            ),
          ),
        if (_roles.length < 5)
          ModuleGPillButton(
            label: '+ Add Collaborator Role',
            style: ModuleGButtonStyle.outline,
            fullWidth: true,
            onPressed: () => setState(() => _roles.add(_DraftRoleEntry())),
          ),
      ],
    );
  }

  Widget _buildStepMedia() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'REFERENCE MEDIA (${_media.length}/5)',
          style: ModuleGTypography.sectionLabel(),
        ),
        const SizedBox(height: 6),
        const Text(
          'Upload moodboards, style frames, or treatment PDFs. Only verified active uploads owned by you are attached.',
          style: TextStyle(fontSize: 12.5, color: ModuleGColors.textSecondary),
        ),
        const SizedBox(height: 12),
        if (_isUploadingMedia)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: LinearProgressIndicator(
              value: _uploadProgress > 0 ? _uploadProgress : null,
              color: AppColors.primary,
              backgroundColor: ModuleGColors.border,
            ),
          ),
        ModuleGPillButton(
          label: _isUploadingMedia
              ? 'Uploading & verifying...'
              : 'Upload Reference File',
          style: ModuleGButtonStyle.outline,
          fullWidth: true,
          onPressed:
              _media.length >= 5 || _isUploadingMedia
              ? null
              : _pickAndUploadMedia,
        ),
        const SizedBox(height: 12),
        for (final item in _media)
          ModuleGCard(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                const Icon(Icons.verified_rounded, color: AppColors.success),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    '${item.fileName} (${item.mediaType})',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => setState(() => _media.remove(item)),
                ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _buildStepReview(
    List<TaxonomyCategory> categories,
    List<TaxonomySkill> skills,
  ) {
    final categoryName = categories
        .cast<TaxonomyCategory?>()
        .firstWhere((c) => c?.id == _selectedCategoryId, orElse: () => null)
        ?.name;
    final skillNames = skills
        .where((s) => _selectedSkillIds.contains(s.id))
        .map((s) => s.name)
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ModuleGCard(
          highlight: true,
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const ModuleGTag(
                label: 'Creative Collaboration · Non-Paid',
                tone: ModuleGTagTone.yellow,
              ),
              const SizedBox(height: 10),
              Text(
                _titleCtrl.text.trim(),
                style: ModuleGTypography.cardTitle().copyWith(fontSize: 18),
              ),
              const SizedBox(height: 6),
              Text(
                _goalCtrl.text.trim(),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(_summaryCtrl.text.trim(), style: ModuleGTypography.body()),
              const SizedBox(height: 12),
              Text(
                'Mode: ${_workMode.label}'
                '${_cityCtrl.text.trim().isNotEmpty ? ' · ${_cityCtrl.text.trim()}' : ''}'
                '${_countryCtrl.text.trim().isNotEmpty ? ', ${_countryCtrl.text.trim().toUpperCase()}' : ''}',
                style: ModuleGTypography.metadata(),
              ),
              if (categoryName != null) ...[
                const SizedBox(height: 4),
                Text('Category: $categoryName', style: ModuleGTypography.metadata()),
              ],
              if (skillNames.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  'Skills: ${skillNames.join(', ')}',
                  style: ModuleGTypography.metadata(),
                ),
              ],
              const SizedBox(height: 10),
              Text(
                'Roles (${_roles.length}): ${_roles.map((r) => '${r.titleCtrl.text.trim()} (x${r.requiredCount})').join(', ')}',
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  InputDecoration _inputDeco(String hint) {
    return InputDecoration(
      hintText: hint,
      filled: true,
      fillColor: ModuleGColors.surface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: ModuleGColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: ModuleGColors.border),
      ),
    );
  }
}
