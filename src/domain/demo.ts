import { defaultPreferences, topics, channels, initialState, notificationReducer } from './notifications.ts';
import type { NotificationEvent, Preferences } from './notifications.ts';

const storageKey = 'relay.preferences.v1';
export const scenarios = [
  { topic: 'Property updates', title: 'Price drop on a saved home', body: '18 Maple Avenue is now listed at $640,000.', priority: 'normal' },
  { topic: 'Messages', title: 'New message from your agent', body: 'Alex: I can arrange a tour on Saturday morning.', priority: 'normal' },
  { topic: 'Account', title: 'Security alert', body: 'A new sign-in was detected. Review your recent account activity.', priority: 'high' },
] as const;

// Storage is optional. Validate each field before using it so corrupt or older
// saved data cannot break the application. Fall back on denied storage access.
export function loadPreferences(): Preferences {
  const defaults = defaultPreferences();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    for (const topic of topics) for (const channel of channels) {
      const value = stored?.[topic]?.[channel];
      if (typeof value === 'boolean') defaults[topic][channel] = value;
    }
  } catch { /* Private browsing, corrupt data, or unavailable storage. */ }
  return defaults;
}

// Persist preferences independently of the transient feed.
export function savePreferences(preferences: Preferences): boolean {
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); return true; }
  catch { return false; }
}

export function createEvent(index: number): NotificationEvent {
  return { ...scenarios[index], id: crypto.randomUUID(), createdAt: Date.now() };
}

// Seed fictional history for the first view. Apply saved preferences only to
// future events so the initial example illustrates historical notifications.
export function createDemoState() {
  const now = Date.now();
  let state = initialState();
  scenarios.forEach((event, index) => {
    state = notificationReducer(state, { type: 'receive', event: {
      ...event, id: 'seed-' + index, createdAt: now - (3 - index) * 3600000,
    } });
  });
  state = notificationReducer(state, { type: 'read', id: 'seed-0' });
  return { ...state, preferences: loadPreferences(), deliveries: [] };
}
