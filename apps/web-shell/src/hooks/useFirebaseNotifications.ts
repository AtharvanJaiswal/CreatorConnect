'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { NotificationItem } from '@creatorconnect/contracts';
import { getRealtimeServerUrl } from '../lib/use-realtime-chat';
import {
  getStoredPushToken,
  notificationsClient,
  setStoredPushToken,
} from '../lib/notifications-client';
import {
  getPrivacySafeNotificationCopy,
  isSafeInternalPath,
  resolveNotificationDeepLink,
} from '../components/discovery/NotificationRow';

export interface ForegroundToast {
  id: string;
  title: string;
  body: string;
  deepLink: string;
}

export type PushPermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

export interface UseFirebaseNotificationsOptions {
  userId?: string | null | undefined;
  accessToken?: string | null | undefined;
  onNotificationNew?: ((item: NotificationItem) => void) | undefined;
  onNotificationUpdated?: ((item: NotificationItem) => void) | undefined;
}

function getFirebasePublicConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    firebaseConfig: {
      apiKey,
      ...(authDomain ? { authDomain } : {}),
      projectId,
      ...(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
        ? { storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET }
        : {}),
      messagingSenderId,
      appId,
    },
    vapidKey,
  };
}

export function isFirebaseWebPushConfigured(): boolean {
  return getFirebasePublicConfig() !== null;
}

export function useFirebaseNotifications(options: UseFirebaseNotificationsOptions) {
  const { userId, accessToken, onNotificationNew, onNotificationUpdated } = options;

  const [permission, setPermission] = useState<PushPermissionState>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission as PushPermissionState;
  });
  const [fcmToken, setFcmToken] = useState<string | null>(() => getStoredPushToken());
  const [registering, setRegistering] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [foregroundToast, setForegroundToast] = useState<ForegroundToast | null>(null);

  const onNewRef = useRef(onNotificationNew);
  const onUpdatedRef = useRef(onNotificationUpdated);
  onNewRef.current = onNotificationNew;
  onUpdatedRef.current = onNotificationUpdated;

  const registerWebPush = useCallback(
    async (requestPermissionIfNeeded = false): Promise<string | null> => {
      if (typeof window === 'undefined' || !userId || !accessToken) {
        return null;
      }

      if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        setPermission('unsupported');
        return null;
      }

      const config = getFirebasePublicConfig();
      if (!config) {
        setPushError('Browser push requires NEXT_PUBLIC_FIREBASE_* configuration.');
        return null;
      }

      setRegistering(true);
      setPushError(null);

      try {
        let currentPerm = window.Notification.permission as PushPermissionState;
        if (currentPerm === 'default' && requestPermissionIfNeeded) {
          currentPerm = (await window.Notification.requestPermission()) as PushPermissionState;
        }
        setPermission(currentPerm);

        if (currentPerm !== 'granted') {
          return null;
        }

        const swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
          scope: '/',
        });

        const [{ initializeApp, getApps, getApp }, { getMessaging, getToken, isSupported }] =
          await Promise.all([import('firebase/app'), import('firebase/messaging')]);

        const supported = await isSupported().catch(() => false);
        if (!supported) {
          setPermission('unsupported');
          return null;
        }

        const app = getApps().length > 0 ? getApp() : initializeApp(config.firebaseConfig);
        const messaging = getMessaging(app);
        const token = await getToken(messaging, {
          vapidKey: config.vapidKey,
          serviceWorkerRegistration: swRegistration,
        });

        if (!token) {
          return null;
        }

        await notificationsClient.registerDeviceToken(
          {
            token,
            platform: 'WEB',
            deviceLabel:
              typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 100) : 'Web',
          },
          accessToken,
        );

        setStoredPushToken(token);
        setFcmToken(token);
        return token;
      } catch (err) {
        setPushError(
          err instanceof Error ? err.message : 'Unable to register browser push alerts.',
        );
        return null;
      } finally {
        setRegistering(false);
      }
    },
    [accessToken, userId],
  );

  const unregisterWebPush = useCallback(async () => {
    const tokenToRemove = fcmToken || getStoredPushToken();
    setStoredPushToken(null);
    setFcmToken(null);
    if (!tokenToRemove || !accessToken) return;
    try {
      await notificationsClient.unregisterDeviceToken(tokenToRemove, accessToken);
    } catch {
      // Non-fatal cleanup error
    }
  }, [accessToken, fcmToken]);

  const dismissToast = useCallback(() => {
    setForegroundToast(null);
  }, []);

  // Auto-sync token if browser permission was already granted prior to this session
  useEffect(() => {
    if (!userId || !accessToken) return;
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const currentPerm = window.Notification.permission as PushPermissionState;
      setPermission(currentPerm);
      if (currentPerm === 'granted' && isFirebaseWebPushConfigured()) {
        void registerWebPush(false);
      }
    }
  }, [accessToken, registerWebPush, userId]);

  // Foreground FCM listener
  useEffect(() => {
    if (!userId || typeof window === 'undefined' || !isFirebaseWebPushConfigured()) return;
    if (permission !== 'granted') return;

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      try {
        const config = getFirebasePublicConfig();
        if (!config) return;
        const [{ initializeApp, getApps, getApp }, { getMessaging, onMessage, isSupported }] =
          await Promise.all([import('firebase/app'), import('firebase/messaging')]);
        const supported = await isSupported().catch(() => false);
        if (!supported || cancelled) return;

        const app = getApps().length > 0 ? getApp() : initializeApp(config.firebaseConfig);
        const messaging = getMessaging(app);
        unsubscribe = onMessage(messaging, (payload) => {
          const dataObj = (payload.data || {}) as Record<string, unknown>;
          const type = (typeof dataObj.type === 'string' && dataObj.type) || 'SYSTEM_ANNOUNCEMENT';
          const syntheticItem = {
            id: payload.messageId || String(Date.now()),
            userId: userId,
            type: type as NotificationItem['type'],
            title:
              payload.notification?.title ||
              (typeof dataObj.title === 'string' ? dataObj.title : 'CreatorPeep'),
            body:
              payload.notification?.body ||
              (typeof dataObj.body === 'string' ? dataObj.body : 'New notification'),
            data: dataObj,
            readAt: null,
            createdAt: new Date().toISOString(),
          } satisfies NotificationItem;
          const safeCopy = getPrivacySafeNotificationCopy(syntheticItem);
          const deepLink = resolveNotificationDeepLink(syntheticItem);
          setForegroundToast({
            id: syntheticItem.id,
            title: safeCopy.title,
            body: safeCopy.body,
            deepLink,
          });
        });
      } catch {
        // Ignore foreground listener errors when FCM is unsupported
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [permission, userId]);

  // Socket.IO live in-app notification stream
  useEffect(() => {
    if (!userId || !accessToken) return;

    const realtimeUrl = getRealtimeServerUrl();
    if (!realtimeUrl) return;

    const socket: Socket = io(realtimeUrl, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1500,
    });

    socket.on('notification:new', (item: NotificationItem) => {
      const safeCopy = getPrivacySafeNotificationCopy(item);
      const safeItem: NotificationItem = {
        ...item,
        title: safeCopy.title,
        body: safeCopy.body,
      };
      onNewRef.current?.(safeItem);
      setForegroundToast({
        id: safeItem.id,
        title: safeItem.title,
        body: safeItem.body,
        deepLink: resolveNotificationDeepLink(safeItem),
      });
    });

    socket.on('notification:updated', (item: NotificationItem) => {
      onUpdatedRef.current?.(item);
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken, userId]);

  // Fallback service-worker postMessage listener for notification clicks when client.navigate is unavailable
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: unknown; url?: unknown } | null;
      if (payload?.type === 'NOTIFICATION_CLICK' && isSafeInternalPath(payload.url)) {
        if (window.location.pathname + window.location.search !== payload.url) {
          window.location.assign(payload.url);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  return {
    isConfigured: isFirebaseWebPushConfigured(),
    permission,
    fcmToken,
    registering,
    pushError,
    foregroundToast,
    dismissToast,
    enableBrowserPush: () => registerWebPush(true),
    unregisterWebPush,
  };
}
