import 'package:flutter/material.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/repositories/profile_repository.dart';
import '../../data/repositories/profile_repository_impl.dart';
import '../dialogs/remove_social_account_dialog.dart';

class C10SocialAccountDetailScreen extends StatefulWidget {
  final ProfileRepository? repository;
  final SocialPlatformAccount account;

  const C10SocialAccountDetailScreen({
    super.key,
    this.repository,
    required this.account,
  });

  @override
  State<C10SocialAccountDetailScreen> createState() =>
      _C10SocialAccountDetailScreenState();
}

class _C10SocialAccountDetailScreenState
    extends State<C10SocialAccountDetailScreen> {
  late final ProfileRepository _repo;
  late SocialPlatformAccount _account;
  bool _isSyncing = false;
  bool _isDisconnecting = false;

  @override
  void initState() {
    super.initState();
    _repo = widget.repository ?? ProfileRepositoryImpl();
    _account = widget.account;
  }

  Future<void> _syncMetrics() async {
    setState(() => _isSyncing = true);
    try {
      final accounts = await _repo.refreshSocialAccounts();
      final matched = accounts.firstWhere(
        (a) => a.platform.toLowerCase() == _account.platform.toLowerCase(),
        orElse: () => _account,
      );

      if (mounted) {
        setState(() {
          _account = matched;
          _isSyncing = false;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _account.platform.toLowerCase() == 'youtube'
                  ? 'Refreshed saved server snapshot. On-demand YouTube API sync is not enabled on the server yet.'
                  : 'Refreshed latest social account status.',
            ),
            backgroundColor: AppColors.textPrimary,
            duration: const Duration(seconds: 3),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isSyncing = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                context: ErrorUiContext.profileLoad,
                operation: 'profile.c10SyncMetrics',
              ),
            ),
            backgroundColor: const Color(0xFFD32F2F),
          ),
        );
      }
    }
  }

  Future<void> _disconnect() async {
    if (_isDisconnecting) return;
    final confirm = await RemoveSocialAccountDialog.show(
      context,
      platform: _account.platform,
      handle: _account.handle,
    );
    if (confirm && mounted) {
      setState(() => _isDisconnecting = true);
      try {
        await _repo.disconnectSocialAccount(_account.platform);
        if (!mounted) return;
        Navigator.pop(context, true);
      } catch (e) {
        if (!mounted) return;
        setState(() => _isDisconnecting = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                context: ErrorUiContext.profileSave,
                operation: 'profile.c10Disconnect',
              ),
            ),
            backgroundColor: const Color(0xFFD32F2F),
          ),
        );
      }
    }
  }

  (IconData, Color, Color) _platformVisuals(String platform) {
    switch (platform.toLowerCase()) {
      case 'youtube':
        return (
          Icons.play_circle_filled_rounded,
          const Color(0xFFFFEBEE),
          const Color(0xFFD32F2F),
        );
      case 'linkedin':
        return (
          Icons.business_center_rounded,
          const Color(0xFFE3F2FD),
          const Color(0xFF0A66C2),
        );
      case 'x':
      case 'twitter':
        return (
          Icons.alternate_email_rounded,
          AppColors.surfaceWarm,
          AppColors.textPrimary,
        );
      default:
        return (
          Icons.camera_alt_rounded,
          const Color(0xFFFFF0F5),
          const Color(0xFFE1306C),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundWarm,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(
            Icons.arrow_back_rounded,
            color: AppColors.textPrimary,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          '${_account.platform} Account',
          style: const TextStyle(
            fontFamily: 'Archivo',
            fontSize: 18,
            fontWeight: FontWeight.w800,
            color: AppColors.textPrimary,
          ),
        ),
        centerTitle: false,
      ),
      body: ListView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
        children: [
          // Header Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppColors.surfacePure,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppColors.borderLight, width: 1.5),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Builder(
                      builder: (context) {
                        final visuals = _platformVisuals(_account.platform);
                        return Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: visuals.$2,
                            shape: BoxShape.circle,
                          ),
                          child: Icon(visuals.$1, color: visuals.$3, size: 28),
                        );
                      },
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (_account.displayName != null &&
                              _account.displayName!.trim().isNotEmpty) ...[
                            Text(
                              _account.displayName!.trim(),
                              style: const TextStyle(
                                fontFamily: 'Archivo',
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 2),
                          ],
                          Text(
                            _account.handle != null &&
                                    _account.handle!.isNotEmpty
                                ? '@${_account.handle}'
                                : 'Account not linked',
                            style: TextStyle(
                              fontFamily: 'Archivo',
                              fontSize: _account.displayName != null ? 13 : 18,
                              fontWeight: _account.displayName != null
                                  ? FontWeight.w600
                                  : FontWeight.w800,
                              color: _account.displayName != null
                                  ? AppColors.textSecondary
                                  : AppColors.textPrimary,
                            ),
                          ),
                          if (_account.profileUrl != null &&
                              _account.profileUrl!.isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              _account.profileUrl!,
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.textSecondary,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                          const SizedBox(height: 2),
                          Text(
                            'Last synced: ${_account.lastSyncedText ?? "Not synced yet"}',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: _isSyncing
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            )
                          : const Icon(
                              Icons.sync_rounded,
                              color: AppColors.textPrimary,
                            ),
                      onPressed: _isSyncing ? null : _syncMetrics,
                    ),
                  ],
                ),
                const SizedBox(height: 20),
                Row(
                  children: [
                    Expanded(
                      child: _MetricTile(
                        title: _account.platform.toLowerCase() == 'youtube'
                            ? 'Subscribers'
                            : 'Followers',
                        value: _account.followersCount ?? 'Unavailable',
                        subtitle: _account.followersCount != null
                            ? 'Server-verified'
                            : 'Not available',
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _MetricTile(
                        title: _account.platform.toLowerCase() == 'youtube'
                            ? 'Total Videos'
                            : 'Total Posts',
                        value: _account.postsCount != null
                            ? '${_account.postsCount}'
                            : 'Unavailable',
                        subtitle: _account.postsCount != null
                            ? 'Public media'
                            : 'Not available',
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          // Audience Insights
          const Text(
            'Audience & Channel Stats',
            style: TextStyle(
              fontFamily: 'Archivo',
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: AppColors.surfacePure,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.borderLight),
            ),
            child: Column(
              children: [
                _InsightRow(
                  title: 'Total Channel Views',
                  value: _account.viewCount ?? 'Unavailable',
                ),
                const Divider(height: 24, color: AppColors.borderLight),
                _InsightRow(
                  title: 'Verification Status',
                  value: _account.verificationMethod == 'OAUTH'
                      ? '${_account.status.label} (Google OAuth)'
                      : _account.status.label,
                ),
                const Divider(height: 24, color: AppColors.borderLight),
                const _InsightRow(
                  title: 'Audience Demographics',
                  value: 'Unavailable under read-only scope',
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          if (_account.status != SocialPlatformStatus.verified) ...[
            // Verification CTA
            SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                onPressed: () => Navigator.pushNamed(
                  context,
                  '/profile/verification-centre',
                ),
                icon: const Icon(
                  Icons.verified_rounded,
                  size: 20,
                  color: AppColors.textPrimary,
                ),
                label: const Text(
                  'Verify this account',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
          ],
          SizedBox(
            width: double.infinity,
            height: 48,
            child: TextButton(
              onPressed: _disconnect,
              child: Text(
                'Disconnect ${_account.platform}',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFFD32F2F),
                ),
              ),
            ),
          ),
          const SizedBox(height: 32),
        ],
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  final String title;
  final String value;
  final String subtitle;

  const _MetricTile({
    required this.title,
    required this.value,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surfaceWarm,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: const TextStyle(
              fontFamily: 'Archivo',
              fontSize: 20,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            subtitle,
            style: const TextStyle(fontSize: 11, color: Color(0xFF2E7D32)),
          ),
        ],
      ),
    );
  }
}

class _InsightRow extends StatelessWidget {
  final String title;
  final String value;

  const _InsightRow({required this.title, required this.value});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Flexible(
          child: Text(
            title,
            style: const TextStyle(
              fontSize: 14,
              color: AppColors.textSecondary,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: const TextStyle(
              fontFamily: 'Archivo',
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ),
      ],
    );
  }
}
