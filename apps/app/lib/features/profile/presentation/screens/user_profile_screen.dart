import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../../campaigns/data/repositories/campaign_repository_impl.dart';
import '../../../campaigns/domain/entities/campaign_entities.dart';
import '../../../campaigns/domain/repositories/campaign_repository.dart';
import '../../../chat/presentation/controllers/chat_controllers.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../discovery/presentation/dialogs/pop_dialogs.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../../discovery/presentation/screens/d10_brand_public_profile_screen.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../../portfolio/data/datasources/portfolio_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../../reviews/data/datasources/reviews_remote_datasource.dart';
import '../../../reviews/domain/entities/review_entities.dart';
import '../../application/profile_banner_service.dart';
import '../../data/datasources/profile_remote_datasource.dart';
import '../../data/repositories/profile_repository_impl.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/entities/taxonomy_data.dart';
import '../../domain/repositories/profile_repository.dart';
import '../../domain/services/avatar_image_preprocessor.dart';
import '../bottom_sheets/photo_source_sheet.dart';
import '../bottom_sheets/quick_edit_profile_sheet.dart';
import '../widgets/profile_banner_header.dart';
import '../widgets/profile_sync_banner.dart';
import '../widgets/studio_components.dart';

/// ME-01: My Profile — Creator Studio Hub (Bottom Nav Tab 5).
/// Fetches and renders real authenticated profile, completion, portfolio,
/// social channels, and account security details.
class UserProfileScreen extends StatefulWidget {
  final ProfileRepository? repository;
  final CampaignRepository? campaignRepository;

  const UserProfileScreen({
    super.key,
    this.repository,
    this.campaignRepository,
  });

  @override
  State<UserProfileScreen> createState() => _UserProfileScreenState();
}

class _UserProfileScreenState extends State<UserProfileScreen> {
  late final ProfileRepository _repo;
  late final CampaignRepository _campaignRepo;
  late final VoidCallback _revisionListener;

  bool _isLoading = true;
  bool _isRefreshing = false;
  bool _isSavingAvailability = false;
  bool _isUploadingAvatar = false;
  bool _isUploadingBanner = false;
  double _bannerUploadProgress = 0.0;
  String? _loadError;
  int _selectedTab = 0; // 0=Overview, 1=Portfolio, 2=Socials, 3=Account

  bool _isLoadingApplications = false;
  String? _applicationsError;
  List<ApplicationItem> _applications = const [];
  List<CampaignBrief> _brandBriefs = const [];
  ReputationSummaryEntity? _reputation;
  int _pendingReviewsCount = 0;

  String _userId = '';
  String _userEmail = '';
  String _userPhone = '';
  UserRole _userRole = UserRole.creator;

  BasicInfoData _basicInfo = const BasicInfoData();
  CreatorDetailsData _creatorDetails = const CreatorDetailsData();
  ProfessionalDetailsData _professionalDetails = const ProfessionalDetailsData();
  CompanyDetailsData _companyDetails = const CompanyDetailsData();
  List<SocialPlatformAccount> _socialAccounts = const [];
  List<UserSkillSelection> _userSkills = const [];
  List<CategoryItem> _allCategories = const [];
  List<PortfolioItem> _portfolioItems = const [];
  ProfileOverviewData? _overview;
  bool _proIsAvailable = true;

  @override
  void initState() {
    super.initState();
    _repo = widget.repository ?? ProfileRepositoryImpl.instance;
    _campaignRepo = widget.campaignRepository ?? CampaignRepositoryImpl.instance;
    _revisionListener = () {
      if (mounted && !_isLoading) {
        _loadProfileData();
      }
    };
    ProfileRepositoryImpl.stateRevision.addListener(_revisionListener);
    _loadProfileData();
  }

  @override
  void dispose() {
    ProfileRepositoryImpl.stateRevision.removeListener(_revisionListener);
    super.dispose();
  }

  Future<void> _loadProfileData({bool forceReload = false}) async {
    if (_isRefreshing) return;
    if (forceReload) {
      setState(() {
        _isRefreshing = true;
        _loadError = null;
      });
    } else if (_overview == null) {
      setState(() {
        _isLoading = true;
        _loadError = null;
      });
    }

    try {
      if (forceReload) {
        await _repo.reloadFromBackend();
      }

      UserRole resolvedRole = _userRole;
      try {
        final user = Supabase.instance.client.auth.currentUser;
        if (user != null) {
          _userId = user.id;
          _userEmail = user.email ?? '';
          _userPhone = user.phone ?? '';
          final meta = user.userMetadata ?? {};
          final rawRole = (meta['role'] as String?)?.toUpperCase() ?? 'CREATOR';
          resolvedRole = UserRole.fromString(rawRole);
          if (_userPhone.isEmpty && meta['phone'] != null) {
            _userPhone = meta['phone'].toString();
          }
        }
      } catch (_) {
        // Isolated widget tests without initialized Supabase
      }

      resolvedRole = await _repo.resolveActiveRole(fallback: resolvedRole);

      final basic = await _repo.getBasicInfo();
      final creator = await _repo.getCreatorDetails();
      final professional = await _repo.getProfessionalDetails();
      final company = await _repo.getCompanyDetails();
      final socials = await _repo.getSocialAccounts();
      final skills = await _repo.getUserSkills();
      final categories = await _repo.getCategories();
      final overview = await _repo.getProfileOverview(role: resolvedRole);

      List<PortfolioItem> portfolio = _portfolioItems;
      if (_userId.isNotEmpty) {
        try {
          portfolio = await PortfolioRemoteDataSource().getUserPortfolio(_userId);
        } catch (_) {}
      }

      if (!mounted) return;
      setState(() {
        _userRole = resolvedRole;
        _basicInfo = basic;
        _creatorDetails = creator;
        _professionalDetails = professional;
        _companyDetails = company;
        _socialAccounts = socials;
        _userSkills = skills;
        _allCategories = categories;
        _overview = overview;
        _portfolioItems = portfolio;
        _isLoading = false;
        _isRefreshing = false;
      });
      await _loadQuickActionCounts(role: resolvedRole);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _isRefreshing = false;
        _loadError = AppErrorHandler.friendlyMessage(
          e,
          operation: 'profile.loadStudio',
        );
      });
    }
  }

  String get _displayName {
    if (_userRole == UserRole.brand &&
        _companyDetails.companyName.trim().isNotEmpty) {
      return _companyDetails.companyName.trim();
    }
    if (_basicInfo.displayName.trim().isNotEmpty) {
      return _basicInfo.displayName.trim();
    }
    if (_userEmail.contains('@')) {
      return _userEmail.split('@').first;
    }
    return 'Creator Studio';
  }

  String get _handle {
    for (final s in _socialAccounts) {
      final h = (s.handle ?? '').trim();
      if (h.isNotEmpty) return h.startsWith('@') ? h : '@$h';
    }
    if (_userEmail.contains('@')) {
      return '@${_userEmail.split('@').first}';
    }
    return '';
  }

  String get _effectiveCity {
    if (_userRole == UserRole.brand && _companyDetails.city.trim().isNotEmpty) {
      return _companyDetails.city.trim();
    }
    return _basicInfo.city.trim();
  }

  String get _startingRateLabel {
    final minRate = switch (_userRole) {
      UserRole.professional => _professionalDetails.minRate,
      UserRole.creator => _creatorDetails.minRate,
      _ => null,
    };
    if (minRate == null || minRate <= 0) return 'Set rate';
    return '₹$minRate+';
  }

  List<String> get _selectedCategoryNames {
    final ids = _repo.selectedCategoryIds;
    if (ids.isEmpty) return const [];
    final byId = {for (final c in _allCategories) c.id: c.name};
    return ids.map((id) => byId[id] ?? id).toList();
  }

  Future<void> _onTapCamera() async {
    if (_isUploadingAvatar) return;
    final hasPhoto = (_basicInfo.photoUrl ?? '').trim().isNotEmpty;
    final action = await PhotoSourceSheet.show(
      context,
      hasExistingPhoto: hasPhoto,
    );
    if (action == null || !mounted) return;

    if (action == PhotoSourceAction.remove) {
      setState(() => _isUploadingAvatar = true);
      try {
        await ProfileRemoteDataSource().removeAvatar();
        await _repo.clearUploadedAvatar();
        _invalidateAvatarConsumers();
        if (mounted) {
          setState(() {
            _basicInfo = _basicInfo.copyWith(photoUrl: '');
            _isUploadingAvatar = false;
          });
          _showSnack('Profile photo removed.');
        }
      } catch (e) {
        if (mounted) {
          setState(() => _isUploadingAvatar = false);
          _showSnack(
            AppErrorHandler.friendlyMessage(e, operation: 'profile.removeAvatar'),
            isError: true,
          );
        }
      }
      return;
    }

    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: action == PhotoSourceAction.camera
          ? ImageSource.camera
          : ImageSource.gallery,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 92,
    );
    if (picked == null || !mounted) return;

    setState(() => _isUploadingAvatar = true);
    try {
      final rawBytes = await picked.readAsBytes();
      final prepared = await AvatarImagePreprocessor.prepare(
        rawBytes,
        originalName: picked.name,
      );
      if (!mounted) return;

      final mediaDs = MediaUploadRemoteDataSource();
      final initData = await mediaDs.initiateUpload(
        originalName: prepared.uploadFilename,
        mimeType: prepared.mimeType,
        byteSize: prepared.bytes.length,
        mediaType: MediaType.image,
        purpose: 'PROFILE_AVATAR',
      );
      final uploadId = (initData['uploadId'] ?? initData['assetId']) as String;
      final assetId = (initData['assetId'] ?? uploadId) as String;
      final uploadUrl = initData['uploadUrl'] as String;
      final rawHeaders = initData['requiredHeaders'];
      final requiredHeaders = rawHeaders is Map
          ? rawHeaders.map((k, v) => MapEntry(k.toString(), v.toString()))
          : null;
      await mediaDs.uploadBinaryBytes(
        uploadUrl: uploadUrl,
        bytes: prepared.bytes,
        mimeType: prepared.mimeType,
        requiredHeaders: requiredHeaders,
        cancelToken: CancelToken(),
      );
      await mediaDs.confirmUpload(uploadId);
      final asset = await mediaDs.pollUntilActive(assetId);
      final updatedUser = await ProfileRemoteDataSource().updateUserInfo(
        avatarMediaId: asset.id,
      );
      final newUrl =
          (updatedUser?['avatarUrl'] as String?) ??
          asset.previewUrl ??
          asset.url ??
          '';
      await _repo.syncUploadedAvatar(avatarUrl: newUrl);
      _invalidateAvatarConsumers();
      if (!mounted) return;
      setState(() {
        _basicInfo = _basicInfo.copyWith(photoUrl: newUrl);
        _isUploadingAvatar = false;
      });
      _showSnack('Profile photo updated.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _isUploadingAvatar = false);
      _showSnack(
        AppErrorHandler.friendlyMessage(e, operation: 'profile.uploadAvatar'),
        isError: true,
      );
    }
  }

  Future<void> _onTapBannerAdd() async {
    if (_isUploadingBanner) return;
    final hasBanner = resolveSafeImageUrl(_basicInfo.bannerUrl) != null;
    final action = await PhotoSourceSheet.show(
      context,
      hasExistingPhoto: hasBanner,
    );
    if (action == null || !mounted) return;

    if (action == PhotoSourceAction.remove) {
      setState(() {
        _isUploadingBanner = true;
        _bannerUploadProgress = 0.35;
      });
      try {
        await ProfileBannerService.removeBanner(repository: _repo);
        _invalidateAvatarConsumers();
        if (!mounted) return;
        setState(() {
          _basicInfo = _basicInfo.copyWith(bannerUrl: '');
          _isUploadingBanner = false;
          _bannerUploadProgress = 0.0;
        });
        _showSnack('Profile banner removed.');
      } catch (e) {
        if (!mounted) return;
        setState(() {
          _isUploadingBanner = false;
          _bannerUploadProgress = 0.0;
        });
        _showSnack(
          AppErrorHandler.friendlyMessage(e, operation: 'profile.removeBanner'),
          isError: true,
        );
      }
      return;
    }

    setState(() {
      _isUploadingBanner = true;
      _bannerUploadProgress = 0.06;
    });
    try {
      final newBannerUrl = await ProfileBannerService.pickCropAndUpload(
        context: context,
        sourceAction: action,
        repository: _repo,
        onProgress: (progress, _) {
          if (mounted) setState(() => _bannerUploadProgress = progress);
        },
      );
      if (!mounted) return;
      if (newBannerUrl == null) {
        setState(() {
          _isUploadingBanner = false;
          _bannerUploadProgress = 0.0;
        });
        return;
      }
      _invalidateAvatarConsumers();
      setState(() {
        _basicInfo = _basicInfo.copyWith(bannerUrl: newBannerUrl);
        _isUploadingBanner = false;
        _bannerUploadProgress = 0.0;
      });
      _showSnack('Profile banner updated.');
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isUploadingBanner = false;
        _bannerUploadProgress = 0.0;
      });
      _showSnack(
        AppErrorHandler.friendlyMessage(e, operation: 'profile.uploadBanner'),
        isError: true,
      );
    }
  }

  void _invalidateAvatarConsumers() {
    if (!mounted) return;
    try {
      final container = ProviderScope.containerOf(context, listen: false);
      container.invalidate(homeDashboardProvider);
      container.invalidate(discoveryFeedProvider);
      container.invalidate(recommendationsProvider);
      container.invalidate(conversationsProvider);
      container.invalidate(publicProfileProvider('self'));
      container.invalidate(publicProfileProvider('me'));
      if (_userId.isNotEmpty) {
        container.invalidate(publicProfileProvider(_userId));
      }
    } catch (_) {}
  }

  Future<void> _toggleProAvailability(bool nextValue) async {
    if (_userRole != UserRole.professional || _isSavingAvailability) return;
    final prev = _proIsAvailable;
    setState(() {
      _proIsAvailable = nextValue;
      _isSavingAvailability = true;
    });
    try {
      await ProfileRemoteDataSource().updateProfessionalProfile({
        'isAvailable': nextValue,
      });
      if (!mounted) return;
      setState(() => _isSavingAvailability = false);
      _showSnack(
        nextValue
            ? 'Available Now for Collabs'
            : 'Availability paused.',
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _proIsAvailable = prev;
        _isSavingAvailability = false;
      });
      _showSnack(
        AppErrorHandler.friendlyMessage(e, operation: 'profile.availability'),
        isError: true,
      );
    }
  }

  Future<void> _openQuickEdit() async {
    final saved = await QuickEditProfileSheet.show(
      context,
      initialBasicInfo: _basicInfo,
      email: _userEmail,
      repository: _repo,
      onOpenPersonalDetails: () {
        Navigator.pop(context);
        Navigator.pushNamed(context, '/settings/account-details');
      },
    );
    if (saved == true && mounted) {
      await _loadProfileData(forceReload: true);
      if (mounted) _showSnack('Profile updated.');
    }
  }

  void _openPublicView() {
    final targetId = _userId.isNotEmpty ? _userId : 'self';
    if (_userRole == UserRole.brand) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => D10BrandPublicProfileScreen(brandId: targetId),
        ),
      );
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => D09CreatorPublicProfileScreen(profileId: targetId),
        ),
      );
    }
  }

  void _showSnack(String msg, {bool isError = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? StudioColors.error : StudioColors.ink,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final hPad = width <= 340 ? 14.0 : 16.0;

    return Scaffold(
      backgroundColor: StudioColors.bgPrimary,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            StudioAppBar(
              titleLeading: 'My',
              titleItalic: 'Studio',
              showBack: false,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  StudioCircleIconButton(
                    icon: Icons.share_outlined,
                    tooltip: 'Share Profile',
                    onTap: () => PopDialogs.showShareProfileSheet(
                      context,
                      name: _displayName,
                      handle: _handle,
                      profileId: _userId.isNotEmpty ? _userId : 'self',
                    ),
                  ),
                  const SizedBox(width: 8),
                  StudioCircleIconButton(
                    icon: Icons.settings_outlined,
                    tooltip: 'Settings',
                    onTap: () async {
                      await Navigator.pushNamed(context, '/settings');
                      if (mounted) _loadProfileData(forceReload: true);
                    },
                  ),
                ],
              ),
            ),
            Expanded(
              child: _isLoading
                  ? _buildLoadingSkeleton(hPad)
                  : _loadError != null && _overview == null
                      ? _buildErrorState()
                      : RefreshIndicator(
                          color: StudioColors.ink,
                          backgroundColor: StudioColors.primary,
                          onRefresh: () => _loadProfileData(forceReload: true),
                          child: ListView(
                            physics: const AlwaysScrollableScrollPhysics(),
                            padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 28),
                            children: [
                              if (_overview?.fetchFailed == true) ...[
                                ProfileSyncStatusBanner(
                                  fetchFailed: true,
                                  onRetryLoad: () =>
                                      _loadProfileData(forceReload: true),
                                ),
                                const SizedBox(height: 10),
                              ],
                              _buildHeroCard(),
                              const SizedBox(height: 11),
                              _buildSetupProgressCard(),
                              const SizedBox(height: 11),
                              _buildKpiRow(),
                              const SizedBox(height: 11),
                              _buildQuickShortcuts(),
                              const SizedBox(height: 12),
                              StudioSegmentedTabs(
                                labels: const [
                                  'Overview',
                                  'Portfolio',
                                  'Socials',
                                  'Account',
                                ],
                                selectedIndex: _selectedTab,
                                onChanged: (idx) =>
                                    setState(() => _selectedTab = idx),
                              ),
                              const SizedBox(height: 10),
                              _buildTabBody(),
                            ],
                          ),
                        ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildHeroCard() {
    final isVerified = _overview?.isLevel2 == true;
    final isL1 = _overview?.isLevel1 == true;
    final levelText = isVerified
        ? 'L2 Verified'
        : (isL1 ? 'L1 Active' : 'L0 Setup');
    final canToggleAvailability = _userRole == UserRole.professional;

    final subtitleParts = <String>[
      if (_handle.isNotEmpty) _handle,
      if (_effectiveCity.isNotEmpty) _effectiveCity,
    ];

    return DarkStudioHeroCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ProfileBannerHeader(
            bannerUrl: _basicInfo.bannerUrl,
            height: 110,
            borderRadius: BorderRadius.circular(16),
            isEditable: true,
            isUploading: _isUploadingBanner,
            uploadProgress: _isUploadingBanner ? _bannerUploadProgress : null,
            onTapAdd: _onTapBannerAdd,
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              GestureDetector(
                onTap: _onTapCamera,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    CreatorAvatarImage(
                      imageUrl: _basicInfo.photoUrl,
                      name: _displayName,
                      size: 58,
                      borderRadius: 999,
                      backgroundColor: StudioColors.primary,
                      foregroundColor: StudioColors.ink,
                      borderColor: StudioColors.bgPrimary,
                      borderWidth: 2,
                    ),
                    Positioned(
                      right: -2,
                      bottom: -2,
                      child: Container(
                        width: 22,
                        height: 22,
                        decoration: BoxDecoration(
                          color: StudioColors.primary,
                          shape: BoxShape.circle,
                          border: Border.all(color: StudioColors.ink, width: 2),
                        ),
                        child: _isUploadingAvatar
                            ? const Padding(
                                padding: EdgeInsets.all(4),
                                child: CircularProgressIndicator(
                                  strokeWidth: 1.5,
                                  color: StudioColors.ink,
                                ),
                              )
                            : const Icon(
                                Icons.camera_alt_outlined,
                                size: 11,
                                color: StudioColors.ink,
                              ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            _displayName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: StudioColors.bgPrimary,
                              letterSpacing: -0.2,
                            ),
                          ),
                        ),
                        if (isVerified) ...[
                          const SizedBox(width: 5),
                          Container(
                            width: 15,
                            height: 15,
                            decoration: const BoxDecoration(
                              color: StudioColors.success,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.check_rounded,
                              size: 10,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (subtitleParts.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        subtitleParts.join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFFBDB5AA),
                        ),
                      ),
                    ],
                    const SizedBox(height: 7),
                    Wrap(
                      spacing: 5,
                      runSpacing: 4,
                      children: [
                        StudioPillBadge(
                          label: _userRole.apiValue,
                          backgroundColor: StudioColors.primary,
                          textColor: StudioColors.ink,
                        ),
                        StudioPillBadge(
                          label: levelText,
                          backgroundColor: isL1 || isVerified
                              ? StudioColors.success.withValues(alpha: 0.22)
                              : Colors.white.withValues(alpha: 0.12),
                          textColor: isL1 || isVerified
                              ? const Color(0xFF7CE3B0)
                              : const Color(0xFFDFD8CE),
                        ),
                        if (_basicInfo.hubName.trim().isNotEmpty)
                          StudioPillBadge(
                            label: _basicInfo.hubName.trim(),
                            backgroundColor:
                                Colors.white.withValues(alpha: 0.10),
                            textColor: const Color(0xFFDFD8CE),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 13),
          Container(
            padding: const EdgeInsets.only(top: 10),
            decoration: BoxDecoration(
              border: Border(
                top: BorderSide(color: Colors.white.withValues(alpha: 0.12)),
              ),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        canToggleAvailability
                            ? (_proIsAvailable
                                ? 'Available Now for Collabs'
                                : 'Paused — Not Accepting Briefs')
                            : (_userRole == UserRole.creator
                                ? _creatorDetails.availability.label
                                : 'Studio Active'),
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: StudioColors.bgPrimary,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        canToggleAvailability
                            ? 'Brands & studios can discover you'
                            : (_userRole == UserRole.creator
                                ? 'Manage availability in Creator Details (C04)'
                                : 'Active ${_userRole.title} profile'),
                        style: const TextStyle(
                          fontSize: 9.5,
                          color: Color(0xFFA89F94),
                        ),
                      ),
                    ],
                  ),
                ),
                if (canToggleAvailability)
                  Switch.adaptive(
                    value: _proIsAvailable,
                    activeTrackColor: StudioColors.success,
                    onChanged: _isSavingAvailability
                        ? null
                        : _toggleProAvailability,
                  )
                else if (_userRole == UserRole.creator)
                  TextButton(
                    onPressed: () async {
                      await Navigator.pushNamed(
                        context,
                        '/profile/creator-details',
                      );
                      if (mounted) _loadProfileData(forceReload: true);
                    },
                    child: const Text(
                      'Edit →',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: StudioColors.primary,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 11),
          Row(
            children: [
              Expanded(
                flex: 115,
                child: SizedBox(
                  height: 44,
                  child: ElevatedButton(
                    onPressed: _openQuickEdit,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: StudioColors.primary,
                      foregroundColor: StudioColors.ink,
                      elevation: 0,
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 0,
                      ),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'Edit Profile',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        height: 1.15,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 100,
                child: SizedBox(
                  height: 44,
                  child: OutlinedButton(
                    onPressed: _openPublicView,
                    style: OutlinedButton.styleFrom(
                      backgroundColor: Colors.white.withValues(alpha: 0.10),
                      foregroundColor: StudioColors.bgPrimary,
                      side: BorderSide(
                        color: Colors.white.withValues(alpha: 0.18),
                      ),
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 0,
                      ),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'Public View',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        height: 1.15,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildSetupProgressCard() {
    final overview = _overview;
    final hasScore = overview != null && overview.isScoreAvailable;
    final pct = hasScore ? overview.completionPercentage.clamp(0, 100) : 0;
    final isL1 = overview?.isLevel1 ?? false;
    final isL2 = overview?.isLevel2 ?? false;

    final statusPill = isL2
        ? StudioPillBadge.mint('L2 Verified')
        : (isL1
            ? StudioPillBadge.mint('L1 Done')
            : StudioPillBadge.warning('In Progress'));

    final subtitle = !hasScore
        ? 'Tap Manage to view and complete your profile steps'
        : (isL2
            ? 'All L1 & L2 verification milestones complete'
            : (isL1
                ? 'Next milestone: Submit L2 social verification badge'
                : 'Complete remaining setup steps to unlock discovery'));

    return StudioCard(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      onTap: () async {
        await Navigator.pushNamed(context, '/profile/completion');
        if (mounted) _loadProfileData(forceReload: true);
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      hasScore
                          ? 'Profile Setup · $pct%'
                          : 'Profile Setup · Pending sync',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w900,
                        color: StudioColors.ink,
                      ),
                    ),
                    statusPill,
                  ],
                ),
              ),
              const SizedBox(width: 8),
              const Text(
                'Manage →',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: StudioColors.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(StudioRadii.pill),
            child: LinearProgressIndicator(
              value: hasScore ? pct / 100.0 : 0.0,
              minHeight: 5,
              backgroundColor: StudioColors.bgSecondary,
              color: StudioColors.success,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            style: const TextStyle(
              fontSize: 10.5,
              color: StudioColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  String get _reviewsKpiValue {
    final avg = _reputation?.averageRating;
    final total = _reputation?.totalReviews ?? 0;
    if (avg == null || total <= 0) return 'New';
    return '${avg.toStringAsFixed(1)} ★';
  }

  Widget _buildKpiRow() {
    return Row(
      children: [
        Expanded(
          child: StudioMetricTile(
            value: _startingRateLabel,
            label: 'Start Rate',
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: InkWell(
            onTap: FeatureFlags.enablePeerReviews
                ? () async {
                    await Navigator.pushNamed(context, '/reviews');
                    if (mounted) await _loadQuickActionCounts();
                  }
                : null,
            borderRadius: BorderRadius.circular(18),
            child: StudioMetricTile(
              value: _reviewsKpiValue,
              label: (_reputation?.totalReviews ?? 0) > 0
                  ? '${_reputation!.totalReviews} Reviews'
                  : 'Reviews',
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: StudioMetricTile(
            value: '${_portfolioItems.length}',
            label: 'Portfolio',
          ),
        ),
      ],
    );
  }

  Future<void> _loadQuickActionCounts({UserRole? role}) async {
    final targetRole = role ?? _userRole;
    if (!mounted) return;
    setState(() {
      _isLoadingApplications = true;
      _applicationsError = null;
    });
    if (FeatureFlags.enablePeerReviews && _userId.isNotEmpty) {
      try {
        final reviewsDs = ReviewsRemoteDataSource();
        final rep = await reviewsDs.getUserReputation(_userId);
        final pending = await reviewsDs.getPendingReviews();
        if (mounted) {
          setState(() {
            _reputation = rep;
            _pendingReviewsCount = pending.length;
          });
        }
      } catch (_) {}
    }
    try {
      if (targetRole == UserRole.brand) {
        final briefs = await _campaignRepo.getBrandBriefs();
        if (!mounted) return;
        setState(() {
          _brandBriefs = briefs;
          _isLoadingApplications = false;
        });
      } else {
        final apps = await _campaignRepo.getMyApplications();
        if (!mounted) return;
        setState(() {
          _applications = apps;
          _isLoadingApplications = false;
        });
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoadingApplications = false;
        _applicationsError = 'Unavailable';
      });
    }
  }

  void _showReferUnavailableSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: StudioColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: StudioColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: StudioColors.tintYellow,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFF2D874)),
                    ),
                    child: const Icon(
                      Icons.card_giftcard_rounded,
                      color: StudioColors.ink,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Referrals Not Available Yet',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w900,
                            color: StudioColors.ink,
                          ),
                        ),
                        SizedBox(height: 2),
                        Text(
                          'Invite links & referral tracking',
                          style: TextStyle(
                            fontSize: 12,
                            color: StudioColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Text(
                'CreatorPeep referral codes, invite links, and referral reward tracking are awaiting backend API support in a future release.',
                style: TextStyle(
                  fontSize: 13,
                  height: 1.45,
                  color: StudioColors.textSecondary,
                ),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: StudioPrimaryButton(
                  label: 'Got it',
                  height: 46,
                  onPressed: () => Navigator.pop(ctx),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildQuickShortcuts() {
    final isBrand = _userRole == UserRole.brand;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final animDuration =
        reduceMotion ? Duration.zero : const Duration(milliseconds: 200);

    final shortlistedCount = _applications
        .where((a) => a.status == ApplicationStatus.shortlisted)
        .length;
    final pendingCount = _applications
        .where(
          (a) =>
              a.status == ApplicationStatus.submitted ||
              a.status == ApplicationStatus.underReview,
        )
        .length;

    final String primaryTitle = isBrand ? 'My Briefs' : 'My Applications';
    final String primarySubtitle;
    final String? primaryBadge;

    if (_isLoadingApplications) {
      primarySubtitle = 'Syncing status…';
      primaryBadge = null;
    } else if (_applicationsError != null) {
      primarySubtitle = 'Tap to view or retry';
      primaryBadge = null;
    } else if (isBrand) {
      final activeCount = _brandBriefs
          .where((b) => b.status == CampaignStatus.published)
          .length;
      primarySubtitle = _brandBriefs.isEmpty
          ? '0 briefs posted'
          : '${_brandBriefs.length} posted';
      primaryBadge = activeCount > 0 ? '$activeCount active' : null;
    } else {
      primarySubtitle = _applications.isEmpty
          ? '0 submitted'
          : '${_applications.length} submitted';
      if (shortlistedCount > 0) {
        primaryBadge = '$shortlistedCount shortlisted';
      } else if (pendingCount > 0) {
        primaryBadge = '$pendingCount pending';
      } else {
        primaryBadge = null;
      }
    }

    final appliedCard = _Me01QuickActionCard(
      icon: isBrand
          ? Icons.campaign_outlined
          : Icons.assignment_turned_in_outlined,
      title: primaryTitle,
      subtitle: primarySubtitle,
      badgeLabel: primaryBadge,
      isLoading: _isLoadingApplications,
      isHighlighted: true,
      animationDuration: animDuration,
      onTap: () async {
        await Navigator.pushNamed(
          context,
          isBrand
              ? '/campaigns/brand-dashboard'
              : (FeatureFlags.enableCorporateApplications
                  ? '/campaigns/my-applications'
                  : '/conversations'),
        );
        if (!mounted) return;
        try {
          ProviderScope.containerOf(context, listen: false)
              .invalidate(moduleGMyApplicationsProvider);
        } catch (_) {}
        await _loadQuickActionCounts();
      },
    );

    final referCard = isBrand
        ? _Me01QuickActionCard(
            icon: Icons.bookmark_border_rounded,
            title: 'Shortlisted',
            subtitle: 'Saved creators',
            badgeLabel: null,
            isLoading: false,
            isHighlighted: false,
            animationDuration: animDuration,
            onTap: () async {
              await Navigator.pushNamed(context, '/brand/shortlist');
            },
          )
        : _Me01QuickActionCard(
            icon: Icons.card_giftcard_rounded,
            title: 'Refer',
            subtitle: 'Unavailable yet',
            badgeLabel: null,
            isLoading: false,
            isHighlighted: false,
            animationDuration: animDuration,
            onTap: _showReferUnavailableSheet,
          );

    final reviewsCard = FeatureFlags.enablePeerReviews
        ? Padding(
            padding: const EdgeInsets.only(top: 12),
            child: _Me01QuickActionCard(
              icon: Icons.star_outline_rounded,
              title: 'My Reviews',
              subtitle: (_reputation?.totalReviews ?? 0) > 0
                  ? '${_reputation!.averageRating!.toStringAsFixed(1)} avg · ${_reputation!.totalReviews} received'
                  : 'Pending & received feedback',
              badgeLabel: _pendingReviewsCount > 0
                  ? '$_pendingReviewsCount pending'
                  : null,
              isLoading: false,
              isHighlighted: _pendingReviewsCount > 0,
              animationDuration: animDuration,
              onTap: () async {
                await Navigator.pushNamed(context, '/reviews');
                if (mounted) await _loadQuickActionCounts();
              },
            ),
          )
        : const SizedBox.shrink();

    final membershipWalletCard = Padding(
      padding: const EdgeInsets.only(top: 12),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: _Me01QuickActionCard(
                icon: isBrand
                    ? Icons.workspace_premium_outlined
                    : Icons.account_balance_wallet_outlined,
                title: isBrand ? 'Brand Plan' : 'Earnings Wallet',
                subtitle: isBrand
                    ? 'Quotas & GST billing'
                    : 'Balance & Bank/UPI',
                badgeLabel: null,
                isLoading: false,
                isHighlighted: false,
                animationDuration: animDuration,
                onTap: () => Navigator.pushNamed(
                  context,
                  isBrand ? '/membership/subscription' : '/membership/wallet',
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _Me01QuickActionCard(
                icon: Icons.auto_awesome_outlined,
                title: 'Membership',
                subtitle: isBrand ? 'Brand plans' : 'Creator plans',
                badgeLabel: null,
                isLoading: false,
                isHighlighted: false,
                animationDuration: animDuration,
                onTap: () => Navigator.pushNamed(context, '/membership/plans'),
              ),
            ),
          ],
        ),
      ),
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 260) {
          return Column(
            children: [
              appliedCard,
              const SizedBox(height: 12),
              referCard,
              reviewsCard,
              membershipWalletCard,
            ],
          );
        }
        return Column(
          children: [
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: appliedCard),
                  const SizedBox(width: 12),
                  Expanded(child: referCard),
                ],
              ),
            ),
            reviewsCard,
            membershipWalletCard,
          ],
        );
      },
    );
  }

  Widget _buildTabBody() {
    switch (_selectedTab) {
      case 0:
        return _buildOverviewTab();
      case 1:
        return _buildPortfolioTab();
      case 2:
        return _buildSocialsTab();
      default:
        return _buildAccountTab();
    }
  }

  Widget _buildOverviewTab() {
    final cats = _selectedCategoryNames;
    final bioText = _userRole == UserRole.brand
        ? _companyDetails.description.trim()
        : _basicInfo.bio.trim();

    return Column(
      children: [
        StudioCard(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const StudioSectionLabel('About'),
                  InkWell(
                    onTap: _openQuickEdit,
                    child: const Text(
                      'Edit',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        decoration: TextDecoration.underline,
                        color: StudioColors.ink,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                bioText.isNotEmpty
                    ? bioText
                    : 'Add a short bio so brands and peers know your creative style.',
                style: TextStyle(
                  fontSize: 12.5,
                  height: 1.45,
                  color: bioText.isNotEmpty
                      ? StudioColors.textSecondary
                      : StudioColors.textMuted,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 11),
        if (_userRole == UserRole.brand)
          StudioCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const StudioSectionLabel('Company Details'),
                    InkWell(
                      onTap: () async {
                        await Navigator.pushNamed(
                          context,
                          '/profile/company-details',
                        );
                        if (mounted) _loadProfileData(forceReload: true);
                      },
                      child: const Text(
                        'Edit',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          decoration: TextDecoration.underline,
                          color: StudioColors.ink,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (_companyDetails.businessCategory.isNotEmpty ||
                    _companyDetails.teamSize.isNotEmpty) ...[
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      if (_companyDetails.businessCategory.isNotEmpty)
                        StudioPillBadge.yellow(
                          _companyDetails.businessCategory,
                        ),
                      if (_companyDetails.teamSize.isNotEmpty)
                        StudioPillBadge.gray(
                          'Team: ${_companyDetails.teamSize}',
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                ],
                Row(
                  children: [
                    Expanded(
                      child: _NestedInfoTile(
                        label: 'CITY',
                        value: _effectiveCity.isNotEmpty
                            ? _effectiveCity
                            : 'Not set',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _NestedInfoTile(
                        label: 'WEBSITE',
                        value: _companyDetails.websiteUrl.trim().isNotEmpty
                            ? _companyDetails.websiteUrl.trim()
                            : 'Not added',
                      ),
                    ),
                  ],
                ),
              ],
            ),
          )
        else
          StudioCard(
            padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const StudioSectionLabel('Categories, Skills & Languages'),
                  InkWell(
                    onTap: () async {
                      await Navigator.pushNamed(
                        context,
                        '/profile/category-skills',
                      );
                      if (mounted) _loadProfileData(forceReload: true);
                    },
                    child: const Text(
                      'Edit',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        decoration: TextDecoration.underline,
                        color: StudioColors.ink,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (cats.isEmpty &&
                  _userSkills.isEmpty &&
                  _basicInfo.languages.isEmpty)
                const Text(
                  'No categories or skills selected yet.',
                  style: TextStyle(
                    fontSize: 12,
                    color: StudioColors.textMuted,
                  ),
                )
              else
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final c in cats) StudioPillBadge.yellow(c),
                    for (final s in _userSkills)
                      StudioPillBadge.gray(
                        '${s.name} · ${s.proficiency.label.substring(0, 3)}',
                      ),
                    if (_basicInfo.languages.isNotEmpty)
                      StudioPillBadge.gray(_basicInfo.languages.join(' · ')),
                  ],
                ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: _NestedInfoTile(
                      label: 'CITY & HUB',
                      value: _effectiveCity.isNotEmpty
                          ? (_basicInfo.hubName.isNotEmpty
                              ? '$_effectiveCity · ${_basicInfo.hubName}'
                              : _effectiveCity)
                          : 'Not set',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _NestedInfoTile(
                      label: 'DELIVERABLES',
                      value: _startingRateLabel,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildPortfolioTab() {
    return StudioCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              StudioSectionLabel('My Portfolio (${_portfolioItems.length})'),
              SizedBox(
                height: 34,
                child: ElevatedButton(
                  onPressed: () async {
                    await Navigator.pushNamed(context, '/portfolio');
                    if (mounted) _loadProfileData(forceReload: true);
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: StudioColors.primary,
                    foregroundColor: StudioColors.ink,
                    elevation: 0,
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 0,
                    ),
                    shape: const StadiumBorder(),
                  ),
                  child: const Text(
                    '+ Add Work',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      height: 1.15,
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (_portfolioItems.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: StudioColors.tintWarm,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: StudioColors.border),
              ),
              child: const Column(
                children: [
                  Icon(
                    Icons.collections_bookmark_outlined,
                    size: 28,
                    color: StudioColors.textMuted,
                  ),
                  SizedBox(height: 6),
                  Text(
                    'No portfolio work added yet',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: StudioColors.ink,
                    ),
                  ),
                  SizedBox(height: 2),
                  Text(
                    'Add reels, lookbooks, or external links to showcase your work.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 11,
                      color: StudioColors.textSecondary,
                    ),
                  ),
                ],
              ),
            )
          else
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _portfolioItems.length.clamp(0, 6),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 3,
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: 1.0,
              ),
              itemBuilder: (context, index) {
                final item = _portfolioItems[index];
                final thumb = item.primaryThumbnailUrl ?? '';
                return InkWell(
                  onTap: () => Navigator.pushNamed(context, '/portfolio'),
                  borderRadius: BorderRadius.circular(13),
                  child: Container(
                    decoration: BoxDecoration(
                      color: StudioColors.tintWarm,
                      borderRadius: BorderRadius.circular(13),
                      border: Border.all(color: StudioColors.border, width: 1.5),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: thumb.isNotEmpty
                        ? SafeImage(url: thumb, fit: BoxFit.cover)
                        : Center(
                            child: Padding(
                              padding: const EdgeInsets.all(6),
                              child: Text(
                                item.title,
                                maxLines: 2,
                                textAlign: TextAlign.center,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  color: StudioColors.ink,
                                ),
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

  Widget _buildSocialsTab() {
    final linked = _socialAccounts
        .where((s) => s.status != SocialPlatformStatus.notConnected)
        .toList();

    return StudioCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const StudioSectionLabel('Connected Channels'),
              InkWell(
                onTap: () async {
                  await Navigator.pushNamed(
                    context,
                    '/profile/social-accounts',
                  );
                  if (mounted) _loadProfileData(forceReload: true);
                },
                child: const Text(
                  'Manage',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    decoration: TextDecoration.underline,
                    color: StudioColors.ink,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (linked.isEmpty)
            const Text(
              'No social channels connected yet. Connect YouTube or Instagram to verify your audience.',
              style: TextStyle(fontSize: 12, color: StudioColors.textSecondary),
            )
          else
            Column(
              children: linked.map((acc) {
                final isVer = acc.status == SocialPlatformStatus.verified;
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 9,
                  ),
                  decoration: BoxDecoration(
                    color: StudioColors.tintYellow,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFF2D874)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${acc.platform} · ${acc.handle ?? 'Connected'}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w900,
                                color: StudioColors.ink,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              acc.status.label,
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: isVer
                                    ? StudioColors.success
                                    : StudioColors.warning,
                              ),
                            ),
                          ],
                        ),
                      ),
                      OutlinedButton(
                        onPressed: () => Navigator.pushNamed(
                          context,
                          '/profile/social-account-detail',
                          arguments: acc,
                        ),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 30),
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          side: const BorderSide(color: StudioColors.border),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              StudioRadii.pill,
                            ),
                          ),
                        ),
                        child: const Text(
                          'Metrics',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: StudioColors.ink,
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Widget _buildAccountTab() {
    return StudioCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Account & Security',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w900,
                  color: StudioColors.ink,
                ),
              ),
              StudioPillBadge.mint('LOCKED'),
            ],
          ),
          const SizedBox(height: 10),
          _NestedInfoTile(
            label: 'REGISTERED EMAIL · CANNOT CHANGE',
            value: _userEmail.isNotEmpty ? _userEmail : 'Not available',
          ),
          const SizedBox(height: 8),
          _NestedInfoTile(
            label: 'REGISTERED MOBILE · CANNOT CHANGE',
            value: _userPhone.isNotEmpty
                ? _userPhone
                : 'Not linked to SMS OTP',
          ),
          const SizedBox(height: 10),
          InkWell(
            onTap: () =>
                Navigator.pushNamed(context, '/settings/account-details'),
            borderRadius: BorderRadius.circular(10),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: StudioColors.tintYellow,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFF2D874)),
              ),
              child: const Text(
                'Credentials are protected for verification integrity. Manage security in Settings → Personal Details (N02).',
                style: TextStyle(
                  fontSize: 10.5,
                  height: 1.4,
                  color: Color(0xFF7C5804),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLoadingSkeleton(double hPad) {
    return ListView(
      padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 24),
      children: const [
        SkeletonBox(width: double.infinity, height: 175, borderRadius: 24),
        SizedBox(height: 12),
        SkeletonBox(width: double.infinity, height: 76, borderRadius: 20),
        SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: SkeletonBox(
                width: double.infinity,
                height: 60,
                borderRadius: 15,
              ),
            ),
            SizedBox(width: 8),
            Expanded(
              child: SkeletonBox(
                width: double.infinity,
                height: 60,
                borderRadius: 15,
              ),
            ),
            SizedBox(width: 8),
            Expanded(
              child: SkeletonBox(
                width: double.infinity,
                height: 60,
                borderRadius: 15,
              ),
            ),
          ],
        ),
        SizedBox(height: 12),
        SkeletonBox(width: double.infinity, height: 140, borderRadius: 20),
      ],
    );
  }

  Widget _buildErrorState() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.cloud_off_rounded,
              size: 42,
              color: StudioColors.textMuted,
            ),
            const SizedBox(height: 12),
            Text(
              _loadError ?? 'Could not load your Studio profile.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: StudioColors.textSecondary,
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: 160,
              child: StudioPrimaryButton(
                label: 'Retry',
                height: 44,
                onPressed: () => _loadProfileData(forceReload: true),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _NestedInfoTile extends StatelessWidget {
  final String label;
  final String value;

  const _NestedInfoTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: StudioColors.tintWarm,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: StudioColors.divider),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 9,
              fontWeight: FontWeight.w800,
              color: StudioColors.textMuted,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: StudioColors.ink,
            ),
          ),
        ],
      ),
    );
  }
}

class _Me01QuickActionCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? badgeLabel;
  final bool isLoading;
  final bool isHighlighted;
  final Duration animationDuration;
  final VoidCallback onTap;

  const _Me01QuickActionCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.badgeLabel,
    required this.isLoading,
    required this.isHighlighted,
    required this.animationDuration,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return BouncingScaleTap(
      onTap: onTap,
      child: Material(
        color: StudioColors.surface,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(18),
          child: AnimatedContainer(
            duration: animationDuration,
            curve: Curves.easeOutCubic,
            constraints: const BoxConstraints(minHeight: 84),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: isHighlighted
                    ? const Color(0xFFE7DFCF)
                    : StudioColors.border,
                width: 1.1,
              ),
              boxShadow: [
                BoxShadow(
                  color: StudioColors.ink.withValues(alpha: 0.04),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    AnimatedContainer(
                      duration: animationDuration,
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        color: isHighlighted
                            ? StudioColors.tintYellow
                            : StudioColors.tintWarm,
                        borderRadius: BorderRadius.circular(11),
                        border: Border.all(
                          color: isHighlighted
                              ? const Color(0xFFF2D874)
                              : StudioColors.border,
                        ),
                      ),
                      child: AnimatedOpacity(
                        duration: animationDuration,
                        opacity: isLoading ? 0.55 : 1.0,
                        child: Icon(icon, size: 17, color: StudioColors.ink),
                      ),
                    ),
                    if (badgeLabel != null)
                      Flexible(
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: StudioColors.tintYellow,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: const Color(0xFFF2D874)),
                          ),
                          child: Text(
                            badgeLabel!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                              color: StudioColors.ink,
                            ),
                          ),
                        ),
                      )
                    else
                      const Icon(
                        Icons.chevron_right_rounded,
                        size: 18,
                        color: StudioColors.textMuted,
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w900,
                    color: StudioColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: StudioColors.textSecondary,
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
