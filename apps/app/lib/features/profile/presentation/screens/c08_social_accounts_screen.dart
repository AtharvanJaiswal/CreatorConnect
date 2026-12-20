import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../widgets/studio_components.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/repositories/profile_repository.dart';
import '../../data/repositories/profile_repository_impl.dart';
import '../bottom_sheets/permission_explainer_sheet.dart';
import '../dialogs/remove_social_account_dialog.dart';
import '../widgets/profile_sync_banner.dart';

class C08SocialAccountsScreen extends StatefulWidget {
  final ProfileRepository? repository;

  const C08SocialAccountsScreen({super.key, this.repository});

  @override
  State<C08SocialAccountsScreen> createState() =>
      _C08SocialAccountsScreenState();
}

class _C08SocialAccountsScreenState extends State<C08SocialAccountsScreen> {
  late final ProfileRepository _repo;
  List<SocialPlatformAccount> _accounts = [];
  bool _isLoading = true;
  bool _connectInProgress = false;
  String? _authorizingPlatform;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _repo = widget.repository ?? ProfileRepositoryImpl.instance;
    _loadAccounts(refreshVerifications: true);
  }

  Future<void> _loadAccounts({
    bool forceReload = false,
    bool refreshVerifications = false,
  }) async {
    setState(() {
      _isLoading = true;
      _loadError = null;
    });
    try {
      if (forceReload) {
        await _repo.reloadFromBackend();
      }
      final list = refreshVerifications
          ? await _tryRefreshSocialAccounts()
          : await _repo.getSocialAccounts();
      if (mounted) {
        setState(() {
          _accounts = list;
          _loadError = _repo.lastFetchError;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _loadError = AppErrorHandler.friendlyMessage(
            e,
            context: ErrorUiContext.profileLoad,
            operation: 'profile.c08Load',
          );
          _isLoading = false;
        });
      }
    }
  }

  Future<List<SocialPlatformAccount>> _tryRefreshSocialAccounts() async {
    try {
      return await _repo.refreshSocialAccounts();
    } catch (_) {
      return _repo.getSocialAccounts();
    }
  }

  Future<String?> _promptForHandle(String platform) async {
    var defaultHandle = 'creator.handle';
    try {
      final info = await _repo.getBasicInfo();
      if (info.displayName.trim().isNotEmpty) {
        final slug = info.displayName
            .trim()
            .toLowerCase()
            .replaceAll(RegExp(r'[^a-z0-9._]+'), '.')
            .replaceAll(RegExp(r'^\.+|\.+$'), '');
        if (slug.isNotEmpty) defaultHandle = slug;
      }
    } catch (_) {}

    if (!mounted) return null;
    final ctrl = TextEditingController(text: defaultHandle);
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surfaceWarm,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Text(
          'Connect $platform',
          style: const TextStyle(
            fontFamily: 'Archivo',
            fontSize: 18,
            fontWeight: FontWeight.w800,
          ),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Enter your $platform username/handle to link:',
              style: const TextStyle(
                fontSize: 13,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: ctrl,
              decoration: InputDecoration(
                prefixText: '@',
                hintText: 'your.handle',
                filled: true,
                fillColor: AppColors.surfacePure,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: const BorderSide(color: AppColors.borderLight),
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            onPressed: () {
              final clean = ctrl.text.trim().replaceFirst(RegExp(r'^@+'), '');
              if (clean.isEmpty) return;
              Navigator.pop(ctx, clean);
            },
            child: const Text(
              'Authorize & Connect',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
    ctrl.dispose();
    return result;
  }

  Future<void> _handleConnect(SocialPlatformAccount item) async {
    if (_connectInProgress) return;
    setState(() {
      _connectInProgress = true;
    });
    try {
      final confirmed = await PermissionExplainerSheet.show(
        context,
        platform: item.platform,
      );
      if (confirmed != true || !mounted) return;

      final isYouTube = item.platform.toLowerCase() == 'youtube';
      if (isYouTube) {
        setState(() => _authorizingPlatform = item.platform);
        final result = await Navigator.pushNamed(
          context,
          '/profile/connecting-social',
          arguments: {'platform': item.platform, 'repository': _repo},
        );
        if (!mounted) return;
        setState(() => _authorizingPlatform = null);
        await _loadAccounts(refreshVerifications: true);
        if (!mounted) return;
        if (result == true) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('YouTube channel connected and verified.'),
              backgroundColor: Color(0xFF2E7D32),
            ),
          );
        }
        return;
      }

      final enteredHandle = await _promptForHandle(item.platform);
      if (enteredHandle == null || enteredHandle.isEmpty || !mounted) return;
      final result = await Navigator.pushNamed(
        context,
        '/profile/connecting-social',
        arguments: {
          'platform': item.platform,
          'handle': enteredHandle,
          'repository': _repo,
        },
      );
      if (result == true) {
        _loadAccounts();
      }
    } finally {
      if (mounted) {
        setState(() {
          _connectInProgress = false;
          _authorizingPlatform = null;
        });
      }
    }
  }

  Future<void> _handleDisconnect(SocialPlatformAccount item) async {
    final confirm = await RemoveSocialAccountDialog.show(
      context,
      platform: item.platform,
      handle: item.handle,
    );

    if (confirm && mounted) {
      try {
        await _repo.disconnectSocialAccount(item.platform);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${item.platform} disconnected'),
            backgroundColor: AppColors.textPrimary,
          ),
        );
        _loadAccounts();
      } catch (e) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                context: ErrorUiContext.profileSave,
                operation: 'profile.disconnectSocial',
              ),
            ),
            backgroundColor: const Color(0xFFD32F2F),
          ),
        );
      }
    }
  }

  void _handleViewDetail(SocialPlatformAccount item) async {
    final result = await Navigator.pushNamed(
      context,
      '/profile/social-account-detail',
      arguments: {'account': item, 'repository': _repo},
    );
    if (result == true) {
      _loadAccounts();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: StudioColors.bgPrimary,
      appBar: AppBar(
        backgroundColor: StudioColors.bgPrimary,
        surfaceTintColor: Colors.transparent,
        systemOverlayStyle: SystemUiOverlayStyle.dark,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(
            Icons.arrow_back_rounded,
            color: AppColors.textPrimary,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: const Text(
          'Social Accounts',
          style: TextStyle(
            fontFamily: 'Archivo',
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppColors.textPrimary,
          ),
        ),
        centerTitle: false,
      ),
      body: _isLoading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.primary),
            )
          : RefreshIndicator(
              onRefresh: _loadAccounts,
              color: AppColors.primary,
              child: ListView(
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 12,
                ),
                children: [
                  ProfileSyncStatusBanner(
                    fetchFailed:
                        _loadError != null ||
                        _repo.fetchStatus == ProfileFetchStatus.error,
                    hasUnsyncedDraft: _repo.unsyncedSections.contains(
                      'socialAccounts',
                    ),
                    errorMessage: _loadError ?? _repo.lastFetchError,
                    onRetryLoad: () => _loadAccounts(forceReload: true),
                  ),
                  const Text(
                    'Connect your channels',
                    style: TextStyle(
                      fontFamily: 'Archivo',
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Connecting accounts verifies your audience size and displays live analytics to verified brands.',
                    style: TextStyle(
                      fontSize: 14,
                      color: AppColors.textSecondary,
                      height: 1.4,
                    ),
                  ),
                  const SizedBox(height: 24),
                  ..._accounts.map(_buildAccountCard),
                  const SizedBox(height: 20),
                  // Security info card
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.surfacePure,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.borderLight),
                    ),
                    child: const Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.lock_outline_rounded,
                          color: AppColors.textSecondary,
                          size: 20,
                        ),
                        SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            'Your credentials are never stored. We connect via official OAuth APIs with read-only permissions.',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                              height: 1.4,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 32),
                ],
              ),
            ),
    );
  }

  Widget _buildAccountCard(SocialPlatformAccount item) {
    final effectiveStatus =
        (_authorizingPlatform != null &&
            _authorizingPlatform!.toLowerCase() == item.platform.toLowerCase())
        ? SocialPlatformStatus.authorizing
        : item.status;
    final isConnected =
        effectiveStatus == SocialPlatformStatus.connected ||
        effectiveStatus == SocialPlatformStatus.verified;
    final isExpired = effectiveStatus == SocialPlatformStatus.expired;
    final isAuthorizing = effectiveStatus == SocialPlatformStatus.authorizing;
    final isRetryableError =
        effectiveStatus == SocialPlatformStatus.permissionDenied ||
        effectiveStatus == SocialPlatformStatus.temporarilyUnavailable;

    Color badgeColor;
    Color badgeTextColor;
    switch (effectiveStatus) {
      case SocialPlatformStatus.notConnected:
        badgeColor = const Color(0xFFF5F5F5);
        badgeTextColor = AppColors.textSecondary;
        break;
      case SocialPlatformStatus.authorizing:
        badgeColor = const Color(0xFFE3F2FD);
        badgeTextColor = const Color(0xFF1565C0);
        break;
      case SocialPlatformStatus.connected:
        badgeColor = const Color(0xFFFFF3CD);
        badgeTextColor = const Color(0xFF8A6D00);
        break;
      case SocialPlatformStatus.expired:
      case SocialPlatformStatus.permissionDenied:
      case SocialPlatformStatus.temporarilyUnavailable:
        badgeColor = const Color(0xFFFFEBEE);
        badgeTextColor = const Color(0xFFD32F2F);
        break;
      case SocialPlatformStatus.verified:
        badgeColor = const Color(0xFFE8F5E9);
        badgeTextColor = const Color(0xFF2E7D32);
        break;
    }

    final isYouTube = item.platform.toLowerCase() == 'youtube';
    final metricLabel = isYouTube ? 'subscribers' : 'followers';
    final identitySummary = item.handle != null && item.handle!.isNotEmpty
        ? [
            if (item.displayName != null && item.displayName!.trim().isNotEmpty)
              item.displayName!.trim(),
            '@${item.handle}',
            if (item.followersCount != null)
              '${item.followersCount} $metricLabel',
          ].join(' · ')
        : (isRetryableError &&
              item.rejectionReason != null &&
              item.rejectionReason!.trim().isNotEmpty)
        ? item.rejectionReason!.trim()
        : 'Not linked yet';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surfacePure,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: isConnected
              ? AppColors.primary.withValues(alpha: 0.5)
              : AppColors.borderLight,
          width: isConnected ? 1.5 : 1.0,
        ),
      ),
      child: Column(
        children: [
          Row(
            children: [
              _buildPlatformIcon(item.platform),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          item.platform,
                          style: const TextStyle(
                            fontFamily: 'Archivo',
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: badgeColor,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            effectiveStatus.label,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: badgeTextColor,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      identitySummary,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const Divider(height: 1, color: AppColors.borderLight),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              if (isConnected || isExpired) ...[
                TextButton(
                  onPressed: _connectInProgress
                      ? null
                      : () => _handleDisconnect(item),
                  child: const Text(
                    'Disconnect',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFFD32F2F),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
              ],
              if (isAuthorizing)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 10,
                    ),
                  ),
                  onPressed: null,
                  child: const Text(
                    'Authorizing...',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                )
              else if (!isConnected && !isExpired)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 10,
                    ),
                  ),
                  onPressed: _connectInProgress
                      ? null
                      : () => _handleConnect(item),
                  child: Text(
                    effectiveStatus.actionLabel,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                )
              else if (isExpired)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 10,
                    ),
                  ),
                  onPressed: _connectInProgress
                      ? null
                      : () => _handleConnect(item),
                  child: const Text(
                    'Reconnect',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                )
              else
                OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    side: const BorderSide(color: AppColors.borderLight),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 10,
                    ),
                  ),
                  onPressed: () => _handleViewDetail(item),
                  child: const Text(
                    'View metrics',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildPlatformIcon(String platform) {
    IconData icon;
    Color color;
    switch (platform.toLowerCase()) {
      case 'instagram':
        icon = Icons.camera_alt;
        color = const Color(0xFFE1306C);
        break;
      case 'youtube':
        icon = Icons.play_circle_fill;
        color = const Color(0xFFFF0000);
        break;
      case 'linkedin':
        icon = Icons.business_center;
        color = const Color(0xFF0077B5);
        break;
      default:
        icon = Icons.alternate_email;
        color = AppColors.textPrimary;
        break;
    }

    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        shape: BoxShape.circle,
      ),
      child: Icon(icon, color: color, size: 24),
    );
  }
}
