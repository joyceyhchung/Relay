/// <reference lib="webworker" />
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { parseLiveEvent } from '../domain/live.ts';

const worker = self as unknown as ServiceWorkerGlobalScope;

// Register our click handler before Firebase initializes. Open only the Relay
// scope, never an arbitrary URL supplied by the message payload.
worker.addEventListener('notificationclick', event => {
  if (!event.notification.tag.startsWith('live-')) return;
  event.notification.close();
  event.stopImmediatePropagation();
  event.waitUntil((async () => {
    const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const target = windows.find(client => client.url === worker.registration.scope);
    if (target) await target.focus();
    else await worker.clients.openWindow(worker.registration.scope);
  })());
});
worker.addEventListener('install', event => event.waitUntil(worker.skipWaiting()));
worker.addEventListener('activate', event => event.waitUntil(worker.clients.claim()));

const config = new URL(worker.location.href).searchParams.get('config');
if (config) {
  const app = initializeApp(JSON.parse(config));
  const messaging = getMessaging(app);
  // Relay sends data-only payloads so FCM does not also auto-show a duplicate.
  // The backend saved the inbox entry before sending, so a page need not be open.
  onBackgroundMessage(messaging, async payload => {
    const event = parseLiveEvent(payload.data);
    if (!event || payload.notification) return;
    await worker.registration.showNotification(event.title, {
      body: event.body, tag: event.id, data: { id: event.id },
    });
  });
}
