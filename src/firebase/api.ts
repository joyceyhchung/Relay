import type { Preferences } from '../domain/notifications.ts';
import { parseLiveEvent } from '../domain/live.ts';
const keyName = 'relay.installation.v1';

// An opaque installation capability scopes the local demo's inbox. It is not a
// Firebase credential; still keep it private and do not use it as production auth.
export function installationKey(): string | null {
  try {
    const key = localStorage.getItem(keyName);
    return key && /^[a-f0-9-]{36}$/i.test(key) ? key : null;
  } catch { return null; }
}
export function ensureInstallation(): string {
  const existing = installationKey();
  if (existing) return existing;
  const key = crypto.randomUUID();
  localStorage.setItem(keyName, key);
  return key;
}

async function api<T>(path: string, key: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, {
    method, headers: { 'X-Relay-Installation': key, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Relay API unavailable.');
  return result;
}

export const registerDevice = (key: string, token: string, preferences: Preferences) =>
  api('register', key, 'PUT', { token, preferences });
export const updatePreferences = (key: string, preferences: Preferences) =>
  api('preferences', key, 'PUT', preferences);

export async function fetchInbox(key: string) {
  const result = await api<{ events: unknown[] }>('inbox', key);
  if (!Array.isArray(result.events)) throw new Error('Invalid inbox response.');
  return result.events.map(parseLiveEvent).filter(event => event !== null);
}
export type SendResult = { id: string; inApp: boolean; push: 'accepted' | 'suppressed' | 'failed' };
export const sendNotification = (key: string, scenario: number, preferences: Preferences) =>
  api<SendResult>('send', key, 'POST', { scenario, preferences });
