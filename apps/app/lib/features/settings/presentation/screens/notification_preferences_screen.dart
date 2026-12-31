import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../notifications/domain/entities/notification_entities.dart';
import '../../../notifications/presentation/controllers/notification_controller.dart';
import '../widgets/settings_components.dart';

/// N03: Unified Push & Quiet Hours Preferences Screen
class NotificationPreferencesScreen extends ConsumerWidget {
  const NotificationPreferencesScreen({super.key});

  Future<void> _pickQuietTime(
    BuildContext context, {
    required int? initialMinutes,
    required int fallbackMinutes,
    required ValueChanged<int> onPicked,
  }) async {
    final initial = NotificationSettingsModel.minutesToTimeOfDay(
      initialMinutes,
      fallbackMinutes: fallbackMinutes,
    );
    final picked = await showTimePicker(
      context: context,
      initialTime: initial,
    );
    if (picked != null) {
      onPicked(NotificationSettingsModel.timeOfDayToMinutes(picked));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(unifiedNotificationPrefsProvider);
    final notifier = ref.read(unifiedNotificationPrefsProvider.notifier);
    final settings = state.settings;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: const Text(
          'Notification Preferences',
          style: TextStyle(
            color: AppColors.textPrimary,
            fontWeight: FontWeight.w900,
            fontSize: 19,
          ),
        ),
        leading: IconButton(
          icon: const Icon(
            Icons.arrow_back_rounded,
            color: AppColors.textPrimary,
          ),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: state.isLoading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.primary),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (state.error != null) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.error),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              state.error!,
                              style: const TextStyle(
                                color: AppColors.error,
                                fontWeight: FontWeight.w700,
                                fontSize: 12.5,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: notifier.loadPreferences,
                            child: const Text('Retry'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (state.statusMessage != null) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.accentMint.withValues(alpha: 0.3),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.success),
                      ),
                      child: Text(
                        state.statusMessage!,
                        style: const TextStyle(
                          color: AppColors.success,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Master Push Toggle
                  SettingsGroupCard(
                    title: 'PUSH NOTIFICATIONS',
                    children: [
                      SettingsSwitchTile(
                        title: 'Allow Push Notifications',
                        subtitle:
                            'Receive instant device alerts across chats, collabs, and community',
                        value: settings.pushEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(pushEnabled: val),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),

                  // Category Toggles
                  SettingsGroupCard(
                    title: 'CATEGORIES',
                    children: [
                      SettingsSwitchTile(
                        title: 'Chats & Mentions',
                        subtitle:
                            'Direct messages, requests, and @mentions in threads',
                        value: settings.chatsEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(chatsEnabled: val),
                        ),
                      ),
                      const Divider(
                        height: 1,
                        color: AppColors.backgroundSecondary,
                      ),
                      SettingsSwitchTile(
                        title: 'Collabs & Payouts',
                        subtitle:
                            'Collab invitations, accepted pitches, and payout updates',
                        value: settings.collabsEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(collabsEnabled: val),
                        ),
                      ),
                      const Divider(
                        height: 1,
                        color: AppColors.backgroundSecondary,
                      ),
                      SettingsSwitchTile(
                        title: 'Community Activity',
                        subtitle:
                            'Post likes, comments, replies, and new hub posts',
                        value: settings.communityEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(communityEnabled: val),
                        ),
                      ),
                      const Divider(
                        height: 1,
                        color: AppColors.backgroundSecondary,
                      ),
                      SettingsSwitchTile(
                        title: 'Follows',
                        subtitle: 'Alerts when creators or brands follow you',
                        value: settings.followsEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(followsEnabled: val),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 20),

                  // Quiet Hours (Do Not Disturb)
                  SettingsGroupCard(
                    title: 'QUIET HOURS (DO NOT DISTURB)',
                    children: [
                      SettingsSwitchTile(
                        title: 'Enable Quiet Hours',
                        subtitle:
                            'Silence non-urgent push banners during your rest window (${settings.timezone})',
                        value: settings.quietHoursEnabled,
                        onChanged: (val) => notifier.updateDraft(
                          settings.copyWith(
                            quietHoursEnabled: val,
                            quietHoursStart: settings.quietHoursStart ?? 1320,
                            quietHoursEnd: settings.quietHoursEnd ?? 480,
                          ),
                        ),
                      ),
                      if (settings.quietHoursEnabled) ...[
                        const Divider(
                          height: 1,
                          color: AppColors.backgroundSecondary,
                        ),
                        ListTile(
                          title: const Text(
                            'Start Time',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          subtitle: Text(
                            NotificationSettingsModel.formatMinutes(
                              settings.quietHoursStart,
                              fallbackMinutes: 1320,
                            ),
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          trailing: const Icon(Icons.access_time_rounded),
                          onTap: () => _pickQuietTime(
                            context,
                            initialMinutes: settings.quietHoursStart,
                            fallbackMinutes: 1320,
                            onPicked: (mins) => notifier.updateDraft(
                              settings.copyWith(quietHoursStart: mins),
                            ),
                          ),
                        ),
                        const Divider(
                          height: 1,
                          color: AppColors.backgroundSecondary,
                        ),
                        ListTile(
                          title: const Text(
                            'End Time',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          subtitle: Text(
                            NotificationSettingsModel.formatMinutes(
                              settings.quietHoursEnd,
                              fallbackMinutes: 480,
                            ),
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          trailing: const Icon(Icons.access_time_rounded),
                          onTap: () => _pickQuietTime(
                            context,
                            initialMinutes: settings.quietHoursEnd,
                            fallbackMinutes: 480,
                            onPicked: (mins) => notifier.updateDraft(
                              settings.copyWith(quietHoursEnd: mins),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 28),

                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: state.isSaving
                          ? null
                          : () => notifier.savePreferences(),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppRadii.button),
                        ),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                      child: state.isSaving
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.textPrimary,
                              ),
                            )
                          : const Text(
                              'Save Preferences',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 15,
                              ),
                            ),
                    ),
                  ),
                  const SizedBox(height: 20),
                ],
              ),
            ),
    );
  }
}
