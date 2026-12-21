import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action, NotificationEvent, Preferences } from '../domain/notifications.ts';
import { configured } from './config';
import { enablePush, subscribeForeground } from './client';
import { ensureInstallation, installationKey, fetchInbox, registerDevice, updatePreferences, sendNotification } from './api';

export type Toast = { id: string; title: string; body: string };

export function useLiveNotifications(preferences: Preferences, dispatch: React.Dispatch<Action>, initialIds: Set<string>) {
  const [key, setKey] = useState(installationKey);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [connection, setConnection] = useState(configured ? 'Enable browser push to start.' : 'Firebase is not configured. See the setup guide.');
  const [result, setResult] = useState('');
  const [syncError, setSyncError] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef(new Set(initialIds));
  const currentPreferences = useRef(preferences);
  const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { currentPreferences.current = preferences; }, [preferences]);

  // All incoming paths share this synchronous deduplication boundary. React
  // may batch updates, so a ref prevents push and fetch from enqueuing two toasts.
  const ingest = useCallback((events: NotificationEvent[]) => {
    const additions = events.filter(event => {
      if (seen.current.has(event.id)) return false;
      seen.current.add(event.id);
      return true;
    });
    if (!additions.length) return;
    dispatch({ type: 'receiveLive', events: additions });
    const toast = additions.length === 1
      ? { id: additions[0].id, title: additions[0].title, body: additions[0].body }
      : { id: additions[0].id, title: additions.length + ' new notifications', body: 'Your inbox has been updated.' };
    setToasts(items => [...items, toast].slice(-4));
  }, [dispatch]);

  const dismiss = useCallback((id: string) => setToasts(items => items.filter(item => item.id !== id)), []);

  // FCM foreground messages arrive immediately; catch-up fetch handles missed,
  // delayed, or absent pushes. A hidden document waits until visible to ingest.
  useEffect(() => {
    if (!configured) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    subscribeForeground(event => {
      if (!cancelled && document.visibilityState === 'visible') ingest([event]);
    }).then(unsubscribe => { if (cancelled) unsubscribe(); else cleanup = unsubscribe; })
      .catch(() => { /* Connection panel reports setup failures; inbox fallback remains. */ });
    return () => { cancelled = true; cleanup?.(); };
  }, [ingest]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let inFlight = false;
    async function refresh() {
      if (cancelled || inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try {
        const events = await fetchInbox(key!);
        if (!cancelled && document.visibilityState === 'visible') { ingest(events); setSyncError(''); }
      } catch {
        if (!cancelled) setSyncError('Inbox sync unavailable. Relay will retry when visible.');
      } finally { inFlight = false; }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    const interval = window.setInterval(refresh, 5000);
    return () => {
      cancelled = true; clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [key, ingest]);

  // A previously authorized browser can refresh its Firebase registration token
  // silently when opened. Never request permission during application startup.
  useEffect(() => {
    if (!configured || !('Notification' in window) || Notification.permission !== 'granted' || !key) return;
    let cancelled = false;
    setBusy(true);
    enablePush(false).then(token => {
      if (cancelled) return;
      return registerDevice(key, token, currentPreferences.current).then(() => {
        if (!cancelled) { setReady(true); setConnection('Browser push enabled.'); }
      });
    }).catch(() => { if (!cancelled) setConnection('Reconnect browser push to refresh registration.'); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  // Automatic registration runs on mount only; explicit enable handles newly created keys.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!key || !ready) return;
    // Serialize writes so rapid toggles cannot arrive at the API out of order.
    // The explicit Send request also carries the latest preferences.
    let cancelled = false;
    preferenceWrites.current = preferenceWrites.current.then(async () => {
      if (cancelled) return;
      try {
        await updatePreferences(key, preferences);
        if (!cancelled) setResult(old => old.startsWith('Preference sync') ? '' : old);
      } catch {
        if (!cancelled) setResult('Preference sync failed; retry or send from Relay to sync.');
      }
    });
    return () => { cancelled = true; };
  }, [key, ready, preferences]);

  async function connect() {
    setBusy(true);
    setReady(false);
    setConnection('Connecting to Firebase…');
    try {
      const token = await enablePush(true);
      const id = ensureInstallation();
      await registerDevice(id, token, currentPreferences.current);
      setKey(id); setReady(true); setConnection('Browser push enabled.');
    } catch (error) {
      setConnection(error instanceof Error ? error.message : 'Could not enable notifications.');
    } finally { setBusy(false); }
  }

  async function send(index: number) {
    if (!ready || !key || sending) return;
    setSending(true); setResult('');
    try {
      // The API stores the event, then attempts FCM; we deliberately do not
      // synthesize the UI here. It arrives via onMessage or inbox reconciliation.
      await preferenceWrites.current;
      const response = await sendNotification(key, index, currentPreferences.current);
      setResult((response.inApp ? 'Saved to inbox. ' : 'In-app suppressed. ') +
        (response.push === 'accepted' ? 'FCM accepted push.' : response.push === 'failed' ? 'FCM push failed; check server logs.' : 'Push suppressed.'));
    } catch (error) { setResult(error instanceof Error ? error.message : 'Send failed.'); }
    finally { setSending(false); }
  }
  return { ready, busy, sending, key, connection, result, syncError, toasts, connect, send, dismiss, configured };
}
