import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/datasources/notification_api_service.dart';
import '../../domain/entities/notification_entities.dart';

final notificationApiServiceProvider = Provider<NotificationApiService>(
  (ref) => NotificationApiService(),
);

@immutable
class UnifiedNotificationPrefsState {
  final NotificationSettingsModel settings;
  final bool isLoading;
  final bool isSaving;
  final String? error;
  final String? statusMessage;

  const UnifiedNotificationPrefsState({
    this.settings = const NotificationSettingsModel(),
    this.isLoading = true,
    this.isSaving = false,
    this.error,
    this.statusMessage,
  });

  UnifiedNotificationPrefsState copyWith({
    NotificationSettingsModel? settings,
    bool? isLoading,
    bool? isSaving,
    String? error,
    bool clearError = false,
    String? statusMessage,
    bool clearStatus = false,
  }) {
    return UnifiedNotificationPrefsState(
      settings: settings ?? this.settings,
      isLoading: isLoading ?? this.isLoading,
      isSaving: isSaving ?? this.isSaving,
      error: clearError ? null : (error ?? this.error),
      statusMessage: clearStatus ? null : (statusMessage ?? this.statusMessage),
    );
  }
}

class UnifiedNotificationPrefsNotifier
    extends StateNotifier<UnifiedNotificationPrefsState> {
  final NotificationApiService _apiService;

  UnifiedNotificationPrefsNotifier(this._apiService)
    : super(const UnifiedNotificationPrefsState()) {
    loadPreferences();
  }

  Future<void> loadPreferences() async {
    state = state.copyWith(isLoading: true, clearError: true, clearStatus: true);
    try {
      final fetched = await _apiService.getPreferences();
      if (!mounted) return;
      state = state.copyWith(
        settings: fetched,
        isLoading: false,
        clearError: true,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        error: 'Could not load notification preferences right now.',
      );
    }
  }

  void updateDraft(NotificationSettingsModel next) {
    state = state.copyWith(
      settings: next,
      clearError: true,
      clearStatus: true,
    );
  }

  Future<bool> savePreferences() async {
    state = state.copyWith(isSaving: true, clearError: true, clearStatus: true);
    try {
      final saved = await _apiService.updatePreferences(state.settings);
      if (!mounted) return true;
      state = state.copyWith(
        settings: saved,
        isSaving: false,
        statusMessage: 'Notification preferences saved.',
      );
      return true;
    } catch (e) {
      if (!mounted) return false;
      state = state.copyWith(
        isSaving: false,
        error: 'Could not save preferences. Please try again.',
      );
      return false;
    }
  }
}

final unifiedNotificationPrefsProvider =
    StateNotifierProvider<
      UnifiedNotificationPrefsNotifier,
      UnifiedNotificationPrefsState
    >((ref) {
      return UnifiedNotificationPrefsNotifier(
        ref.watch(notificationApiServiceProvider),
      );
    });
