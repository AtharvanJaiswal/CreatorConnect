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

  const title = notificationData.title || data.title || 'CreatorPeep';
  const body = notificationData.body || data.body || 'You have a new update.';
  const deepLink = fcmOptions.link || data.deepLink || '/notifications';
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
  const targetPath =
    (event.notification && event.notification.data && event.notification.data.deepLink) ||
    '/notifications';

  const safePath =
    typeof targetPath === 'string' && targetPath.startsWith('/') ? targetPath : '/notifications';
  const targetUrl = new URL(safePath, self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client && typeof client.navigate === 'function') {
            return client
              .navigate(targetUrl)
              .then((navigated) => (navigated ? navigated.focus() : client.focus()));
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
