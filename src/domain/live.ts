import { topics } from './notifications.ts';
import type { NotificationEvent, Notification } from './notifications.ts';

// Trust neither FCM's string-valued payload nor a JSON response until validated.
export function parseLiveEvent(value: unknown): NotificationEvent | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const createdAt = typeof item.createdAt === 'number' ? item.createdAt :
    typeof item.createdAt === 'string' && item.createdAt.trim() ? Number(item.createdAt) : NaN;
  if (typeof item.id !== 'string' || !item.id.startsWith('live-') ||
      typeof item.title !== 'string' || !item.title.trim() || item.title.length > 160 ||
      typeof item.body !== 'string' || item.body.length > 1000 ||
      !topics.includes(item.topic as NotificationEvent['topic']) ||
      !Number.isFinite(createdAt) || createdAt < 0 || createdAt > 8.64e15 ||
      (item.priority !== 'normal' && item.priority !== 'high')) return null;
  return { id: item.id, topic: item.topic as NotificationEvent['topic'],
    title: item.title, body: item.body, createdAt, priority: item.priority };
}

const historyKey = 'relay.live-inbox.v1';

// Server history is authoritative; this browser cache preserves read/dismissed UI
// state and lets previously loaded messages remain visible during network outages.
export function loadLiveHistory(): Notification[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const items = new Map<string, Notification>();
    for (const item of raw) {
      const event = parseLiveEvent(item);
      if (event) items.set(event.id, { ...event, read: item.read === true, dismissed: item.dismissed === true });
    }
    return [...items.values()].sort((a, b) => b.createdAt - a.createdAt);
  } catch { return []; }
}
export function saveLiveHistory(feed: Notification[]): boolean {
  try {
    localStorage.setItem(historyKey, JSON.stringify(feed.filter(item => item.id.startsWith('live-'))));
    return true;
  } catch { return false; }
}
