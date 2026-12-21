// Domain types are independent of React and any transport SDK. This makes business
// rules testable and lets a WebSocket, FCM adapter, or HTTP endpoint replace the demo.
export const topics = ['Property updates', 'Messages', 'Account'] as const;
export const channels = ['In-app', 'Push', 'Email'] as const;
export type Topic = typeof topics[number];
export type Channel = typeof channels[number];
export type Preferences = Record<Topic, Record<Channel, boolean>>;
export type NotificationEvent = {
  id: string; topic: Topic; title: string; body: string;
  createdAt: number; priority: 'normal' | 'high';
};
export type Notification = NotificationEvent & { read: boolean; dismissed: boolean };
export type Delivery = {
  id: string; title: string; routed: Channel[]; suppressed: Channel[];
};
export type State = {
  feed: Notification[]; preferences: Preferences; seen: Set<string>; deliveries: Delivery[];
};
export type Action =
  | { type: 'receive'; event: NotificationEvent }
  | { type: 'receiveLive'; events: NotificationEvent[] }
  | { type: 'read'; id: string }
  | { type: 'readAll' }
  | { type: 'dismissBanner'; id: string }
  | { type: 'preference'; topic: Topic; channel: Channel; enabled: boolean };

export function defaultPreferences(): Preferences {
  return {
    'Property updates': { 'In-app': true, Push: true, Email: false },
    Messages: { 'In-app': true, Push: true, Email: true },
    Account: { 'In-app': true, Push: true, Email: true },
  };
}

export function initialState(preferences = defaultPreferences()): State {
  return { feed: [], preferences, seen: new Set(), deliveries: [] };
}

// Route each incoming event against the current preferences, not stale UI state.
// Push and Email are simulated decisions, never actual network deliveries.
export function routeEvent(event: NotificationEvent, preferences: Preferences): Delivery {
  const enabled = preferences[event.topic];
  return {
    id: event.id, title: event.title,
    routed: channels.filter(channel => enabled[channel]),
    suppressed: channels.filter(channel => !enabled[channel]),
  };
}

// A pure reducer makes concurrent event updates predictable. Return the SAME
// state reference for duplicate events and other no-ops so React can bail out.
export function notificationReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'receive': {
      // Check IDs before routing, including events suppressed by preferences.
      // Retried transport events must not produce repeated UI or delivery records.
      if (state.seen.has(action.event.id)) return state;
      const seen = new Set(state.seen).add(action.event.id);
      const delivery = routeEvent(action.event, state.preferences);
      const feed = delivery.routed.includes('In-app')
        ? [{ ...action.event, read: false, dismissed: false }, ...state.feed]
        : state.feed;
      return { ...state, seen, feed, deliveries: [delivery, ...state.deliveries].slice(0, 8) };
    }
    case 'receiveLive': {
      // The server already applied subscriptions at send time. Do not reroute
      // historical events using today's preferences or create fake delivery logs.
      const seen = new Set(state.seen);
      const additions: Notification[] = [];
      for (const event of action.events) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        additions.push({ ...event, read: false, dismissed: false });
      }
      if (!additions.length) return state;
      return { ...state, seen, feed: [...additions, ...state.feed].sort((a, b) => b.createdAt - a.createdAt) };
    }
    case 'read': {
      if (!state.feed.some(item => item.id === action.id && !item.read)) return state;
      // Structural sharing preserves identity of unaffected rows for React.memo.
      return { ...state, feed: state.feed.map(item =>
        item.id === action.id ? { ...item, read: true } : item) };
    }
    case 'readAll':
      if (state.feed.every(item => item.read)) return state;
      return { ...state, feed: state.feed.map(item => item.read ? item : { ...item, read: true }) };
    case 'dismissBanner':
      if (!state.feed.some(item => item.id === action.id && !item.dismissed)) return state;
      return { ...state, feed: state.feed.map(item =>
        item.id === action.id ? { ...item, dismissed: true } : item) };
    case 'preference':
      if (state.preferences[action.topic][action.channel] === action.enabled) return state;
      // Copy only the affected branches. Preferences apply to future events;
      // changing them does not remove historical notifications.
      return { ...state, preferences: {
        ...state.preferences,
        [action.topic]: { ...state.preferences[action.topic], [action.channel]: action.enabled },
      } };
  }
}
