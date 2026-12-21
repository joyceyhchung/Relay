import { initializeApp, getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { configured, firebaseConfig, vapidKey } from './config';
import { parseLiveEvent } from '../domain/live.ts';
import type { NotificationEvent } from '../domain/notifications.ts';

export async function messagingClient() {
  if (!configured) throw new Error('Add Firebase web settings to .env.local.');
  if (!window.isSecureContext || !(await isSupported())) throw new Error('FCM requires a supported browser on HTTPS or localhost.');
  return getMessaging(getApps().length ? getApp() : initializeApp(firebaseConfig));
}

// Register our bundled service worker under the app directory and wait for
// activation before asking Firebase to subscribe this particular registration.
async function registerWorker() {
  const workerUrl = new URL('firebase-messaging-sw.js', document.baseURI);
  workerUrl.searchParams.set('config', JSON.stringify(firebaseConfig));
  const registration = await navigator.serviceWorker.register(workerUrl, { scope: './' });
  if (registration.active?.state === 'activated') return registration;
  return new Promise<ServiceWorkerRegistration>((resolve, reject) => {
    const worker = registration.installing ?? registration.waiting ?? registration.active;
    if (!worker) return reject(new Error('No service worker available.'));
    const cleanup = () => { clearTimeout(timer); worker.removeEventListener('statechange', check); };
    const check = () => {
      if (worker.state === 'activated') { cleanup(); resolve(registration); }
      if (worker.state === 'redundant') { cleanup(); reject(new Error('Service worker installation failed.')); }
    };
    const timer = window.setTimeout(() => { cleanup(); reject(new Error('Service worker activation timed out.')); }, 20000);
    worker.addEventListener('statechange', check);
    check();
  });
}

export async function enablePush(requestPermission: boolean) {
  if (!configured || !window.isSecureContext || !('Notification' in window)) throw new Error('Configure Firebase and use HTTPS or localhost.');
  // Ask permission directly in the click's user activation, before asynchronous SDK checks.
  const permission = requestPermission ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') throw new Error('Notification permission is not granted.');
  const messaging = await messagingClient();
  const serviceWorkerRegistration = await registerWorker();
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration });
  if (!token) throw new Error('Firebase did not return a registration token.');
  return token;
}

// FCM receives data-only events while the document is visible. The event ID is
// shared with the durable server inbox, so polling and push can race safely.
export async function subscribeForeground(receive: (event: NotificationEvent) => void) {
  const messaging = await messagingClient();
  return onMessage(messaging, payload => {
    if (payload.data?.inApp !== 'true') return;
    const event = parseLiveEvent(payload.data);
    if (event) receive(event);
  });
}
