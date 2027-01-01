/* eslint-disable no-restricted-globals */
/**
 * CreatorPeep Firebase Cloud Messaging Web Push Service Worker.
 * Zero external CDN imports and zero embedded secrets (strict CSP safe).
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function isSafeInternalPath(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^\/(?!\/)/.test(trimmed) && !trimmed.includes('\\');
}

function isChatPrivacyType(type) {
  return type === 'CHAT_MESSAGE' || type === 'MESSAGE_RECEIVED' || type === 'CHAT_MENTION';
}

function resolveSwDeepLink(fcmOptions, data) {
  const type = typeof data.type === 'string' ? data.type : '';
  const conversationId =
    typeof data.conversationId === 'string' && data.conversationId.trim()
      ? data.conversationId.trim()
      : null;
  const messageId =
    typeof data.messageId === 'string' && data.messageId.trim() ? data.messageId.trim() : null;

  if (isChatPrivacyType(type) && conversationId) {
    const base = '/messages/' + encodeURIComponent(conversationId);
    return messageId ? base + '?messageId=' + encodeURIComponent(messageId) : base;
  }

  const candidate = (fcmOptions && fcmOptions.link) || (data && data.deepLink) || '/notifications';
  if (isSafeInternalPath(candidate)) {
    return candidate.trim();
  }
  if (conversationId) {
    const base = '/messages/' + encodeURIComponent(conversationId);
    return messageId ? base + '?messageId=' + encodeURIComponent(messageId) : base;
  }
  return '/notifications';
}

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'CreatorPeep', body: event.data.text() } };
  }

  const notificationData = payload.notification || {};
  const data = payload.data || {};
  const fcmOptions = payload.fcmOptions || {};
  const type = typeof data.type === 'string' ? data.type : '';

  const title =
    notificationData.title ||
    data.title ||
    (isChatPrivacyType(type) ? 'New message' : 'CreatorPeep');
  const body = isChatPrivacyType(type)
    ? 'You have a new message. Tap to view.'
    : notificationData.body || data.body || 'You have a new update.';
  const deepLink = resolveSwDeepLink(fcmOptions, data);
  const tag = notificationData.tag || data.tag || data.collapseKey || undefined;
  const icon = notificationData.icon || '/icon.png';

  const options = {
    body,
    icon,
    badge: '/icon.png',
    ...(tag ? { tag, renotify: true } : {}),
    data: {
      ...data,
      deepLink,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const safePath = resolveSwDeepLink({}, notifData);
  const targetUrl = new URL(safePath, self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if (typeof client.postMessage === 'function') {
            client.postMessage({ type: 'NOTIFICATION_CLICK', url: safePath });
          }
          if ('navigate' in client && typeof client.navigate === 'function') {
            return client
              .navigate(targetUrl)
              .then((navigated) => (navigated ? navigated.focus() : client.focus()))
              .catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
