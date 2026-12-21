import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../data/datasources/module_d_remote_datasource.dart';
import '../dialogs/pop_dialogs.dart';

/// D11: Public Profile — More Options Sheet
class D11ProfileMoreOptionsSheet extends StatelessWidget {
  final String userName;
  final String userHandle;
  final String userId;
  final bool isOwnProfile;
  final bool isSaved;
  final bool isBlocked;
  final ValueChanged<bool>? onSavedChanged;
  final VoidCallback onUserBlocked;
  final VoidCallback? onUserUnblocked;
  final void Function(String reason)? onUserReported;
  final Future<bool> Function(String reason, String details)? onReportSubmitted;

  const D11ProfileMoreOptionsSheet({
    super.key,
    required this.userName,
    required this.userHandle,
    required this.userId,
    this.isOwnProfile = false,
    this.isSaved = false,
    this.isBlocked = false,
    this.onSavedChanged,
    required this.onUserBlocked,
    this.onUserUnblocked,
    this.onUserReported,
    this.onReportSubmitted,
  });

  static void show(
    BuildContext context, {
    required String userName,
    required String userHandle,
    required String userId,
    bool isOwnProfile = false,
    bool isSaved = false,
    bool isBlocked = false,
    ValueChanged<bool>? onSavedChanged,
    required VoidCallback onUserBlocked,
    VoidCallback? onUserUnblocked,
    void Function(String reason)? onUserReported,
    Future<bool> Function(String reason, String details)? onReportSubmitted,
  }) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => D11ProfileMoreOptionsSheet(
        userName: userName,
        userHandle: userHandle,
        userId: userId,
        isOwnProfile: isOwnProfile,
        isSaved: isSaved,
        isBlocked: isBlocked,
        onSavedChanged: onSavedChanged,
        onUserBlocked: onUserBlocked,
        onUserUnblocked: onUserUnblocked,
        onUserReported: onUserReported,
        onReportSubmitted: onReportSubmitted,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ds = ModuleDRemoteDataSource();
    final shareUrl = 'https://creatorconnect.in/profile/$userId';

    return SafeArea(
      top: false,
      child: Container(
        decoration: const BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 8),
                child: Text(
                  userHandle.isNotEmpty ? 'Options for $userHandle' : 'Profile Options',
                  style: AppTypography.headingMedium().copyWith(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ListTile(
                      leading: const Icon(
                        Icons.share_outlined,
                        color: AppColors.textPrimary,
                      ),
                      title: const Text(
                        'Share Profile',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      onTap: () {
                        Navigator.pop(context);
                        PopDialogs.showShareProfileSheet(
                          context,
                          name: userName,
                          handle: userHandle,
                          profileId: userId,
                        );
                      },
                    ),
                    const Divider(height: 1, color: AppColors.divider),
                    ListTile(
                      leading: const Icon(
                        Icons.copy_all_rounded,
                        color: AppColors.textPrimary,
                      ),
                      title: const Text(
                        'Copy Profile Link',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      onTap: () async {
                        await Clipboard.setData(ClipboardData(text: shareUrl));
                        if (!context.mounted) return;
                        Navigator.pop(context);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Profile link copied to clipboard'),
                          ),
                        );
                      },
                    ),
                    if (!isOwnProfile) ...[
                      const Divider(height: 1, color: AppColors.divider),
                      ListTile(
                        leading: Icon(
                          isSaved
                              ? Icons.bookmark_rounded
                              : Icons.bookmark_outline_rounded,
                          color: AppColors.textPrimary,
                        ),
                        title: Text(
                          isSaved
                              ? 'Remove from Shortlist'
                              : 'Save to Shortlist',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        onTap: () async {
                          final rootCtx = Navigator.of(context, rootNavigator: true).context;
                          Navigator.pop(context);
                          final nextSaved = !isSaved;
                          final ok = nextSaved
                              ? await ds.saveCreator(userId)
                              : await ds.unsaveCreator(userId);
                          if (!rootCtx.mounted) return;
                          if (!ok) {
                            ScaffoldMessenger.of(rootCtx).showSnackBar(
                              const SnackBar(
                                content: Text(
                                  'Could not update shortlist right now. Please try again.',
                                ),
                              ),
                            );
                            return;
                          }
                          onSavedChanged?.call(nextSaved);
                          if (nextSaved) {
                            PopDialogs.showProfileSavedDialog(
                              rootCtx,
                              handle: userHandle,
                            );
                          } else {
                            ScaffoldMessenger.of(rootCtx).showSnackBar(
                              SnackBar(
                                content: Text(
                                  'Removed $userHandle from shortlist',
                                ),
                              ),
                            );
                          }
                        },
                      ),
                      const Divider(height: 1, color: AppColors.divider),
                      if (isBlocked)
                        ListTile(
                          leading: const Icon(
                            Icons.lock_open_rounded,
                            color: AppColors.textPrimary,
                          ),
                          title: Text(
                            'Unblock $userName',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                              fontSize: 14,
                            ),
                          ),
                          onTap: () {
                            Navigator.pop(context);
                            onUserUnblocked?.call();
                          },
                        )
                      else
                        ListTile(
                          leading: const Icon(
                            Icons.block_rounded,
                            color: AppColors.error,
                          ),
                          title: Text(
                            'Block $userName',
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              color: AppColors.error,
                              fontSize: 14,
                            ),
                          ),
                          onTap: () async {
                            final rootCtx = Navigator.of(context, rootNavigator: true).context;
                            Navigator.pop(context);
                            final confirm =
                                await PopDialogs.showBlockUserConfirmation(
                              rootCtx,
                              userName,
                            );
                            if (confirm == true) {
                              onUserBlocked();
                            }
                          },
                        ),
                      const Divider(height: 1, color: AppColors.divider),
                      ListTile(
                        leading: const Icon(
                          Icons.flag_outlined,
                          color: AppColors.error,
                        ),
                        title: Text(
                          'Report This Profile',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            color: AppColors.error,
                            fontSize: 14,
                          ),
                        ),
                        onTap: () async {
                          final rootCtx = Navigator.of(context, rootNavigator: true).context;
                          Navigator.pop(context);
                          final result =
                              await PopDialogs.showReportProfileSheetDetailed(
                            rootCtx,
                            userName,
                          );
                          if (result == null) return;
                          if (onReportSubmitted != null) {
                            final ok = await onReportSubmitted!(
                              result.reason,
                              result.details,
                            );
                            if (!rootCtx.mounted) return;
                            ScaffoldMessenger.of(rootCtx).showSnackBar(
                              SnackBar(
                                content: Text(
                                  ok
                                      ? 'Report submitted to moderation queue.'
                                      : 'Could not submit report right now. Please try again.',
                                ),
                              ),
                            );
                          } else if (onUserReported != null) {
                            onUserReported!(result.reason);
                          }
                        },
                      ),
                    ],
                  ],
                ),
              ),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 18),
                decoration: const BoxDecoration(
                  border: Border(
                    top: BorderSide(color: AppColors.divider),
                  ),
                ),
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(0, 44),
                    side: const BorderSide(color: AppColors.border, width: 1.5),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  child: const Text(
                    'Cancel',
                    style: TextStyle(
                      color: AppColors.textPrimary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
