import { apiClient } from './api-client';

export interface NotificationSettings {
  userId: string;
  pushEnabled: boolean;
  followsEnabled: boolean;
  chatsEnabled: boolean;
  communityEnabled: boolean;
  collabsEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
  timezone: string;
  mutedConversations: string[];
  updatedAt: string;
}

export interface UpdateNotificationSettingsPayload {
  pushEnabled?: boolean;
  followsEnabled?: boolean;
  chatsEnabled?: boolean;
  communityEnabled?: boolean;
  collabsEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: number | null;
  quietHoursEnd?: number | null;
  timezone?: string;
  mutedConversations?: string[];
}

export interface DeviceTokenRegistrationResult {
  id: string;
  userId: string;
  token: string;
  platform: 'WEB' | 'ANDROID' | 'IOS';
  deviceLabel: string | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
}

const PUSH_TOKEN_STORAGE_KEY = 'creatorpeep_web_push_token';

export function getStoredPushToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredPushToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Non-critical storage error
  }
}

export const notificationsClient = {
  registerDeviceToken(
    input: { token: string; platform?: 'WEB' | 'ANDROID' | 'IOS'; deviceLabel?: string | null },
    authToken?: string | null,
  ): Promise<DeviceTokenRegistrationResult> {
    return apiClient.post<DeviceTokenRegistrationResult>(
      '/api/v1/notifications/devices',
      {
        token: input.token,
        platform: input.platform ?? 'WEB',
        deviceLabel: input.deviceLabel ?? null,
      },
      { token: authToken },
    );
  },

  unregisterDeviceToken(
    fcmToken: string,
    authToken?: string | null,
  ): Promise<{ deleted: boolean; token: string }> {
    return apiClient.delete<{ deleted: boolean; token: string }>(
      `/api/v1/notifications/devices/${encodeURIComponent(fcmToken)}`,
      { token: authToken },
    );
  },

  getSettings(authToken?: string | null): Promise<NotificationSettings> {
    return apiClient.get<NotificationSettings>('/api/v1/notifications/preferences', {
      token: authToken,
    });
  },

  updateSettings(
    payload: UpdateNotificationSettingsPayload,
    authToken?: string | null,
  ): Promise<NotificationSettings> {
    return apiClient.put<NotificationSettings>('/api/v1/notifications/preferences', payload, {
      token: authToken,
    });
  },
};

export async function unregisterStoredPushTokenOnSignOut(authToken?: string | null): Promise<void> {
  const storedToken = getStoredPushToken();
  setStoredPushToken(null);
  if (!storedToken) return;
  try {
    await notificationsClient.unregisterDeviceToken(storedToken, authToken);
  } catch {
    // Never block sign-out on push token cleanup
  }
}
