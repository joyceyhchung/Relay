import { memo, useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { createDemoState, createEvent, savePreferences } from './domain/demo.ts';
import { notificationReducer, topics, routeEvent } from './domain/notifications.ts';
import type { Topic, Channel, NotificationEvent } from './domain/notifications.ts';
import { NotificationFeed } from './components/NotificationFeed';
import { PreferencesPanel } from './components/PreferencesPanel';
import { DeliveryLab } from './components/DeliveryLab';
import { LivePanel, ToastStack } from './components/LivePanel';
import { loadLiveHistory, saveLiveHistory } from './domain/live.ts';
import { useLiveNotifications } from './firebase/useLiveNotifications';

function createInitialState() {
  const state = createDemoState();
  const history = loadLiveHistory();
  // Hydrate cached live messages (including read state) ahead of network sync.
  return { ...state, feed: [...history, ...state.feed].sort((a, b) => b.createdAt - a.createdAt),
    seen: new Set([...state.seen, ...history.map(item => item.id)]) };
}

const UnreadCount = memo(function UnreadCount({ count }: { count: number }) {
  return <span className="unread-count">{count} unread</span>;
});

export default function App() {
  const [state, dispatch] = useReducer(notificationReducer, undefined, createInitialState);
  const [filter, setFilter] = useState<'All' | 'Unread'>('All');
  const [topic, setTopic] = useState<Topic | 'All topics'>('All topics');
  const [status, setStatus] = useState('');
  const [storageOk, setStorageOk] = useState(true);
  // Last emitted ID is preserved so replay simulates actual at-least-once delivery.
  const [lastEvent, setLastEvent] = useState<NotificationEvent | null>(null);
  const live = useLiveNotifications(state.preferences, dispatch, state.seen);

  // The cache is not needed for correctness of FCM delivery: server history
  // recovers missed events even when the browser was closed.
  useEffect(() => { saveLiveHistory(state.feed); }, [state.feed]);

  // Effects are reserved for external side effects. Derived views are calculated
  // from feed state, never synchronized into an extra copy with useEffect.
  useEffect(() => { setStorageOk(savePreferences(state.preferences)); }, [state.preferences]);

  const unread = useMemo(() => state.feed.filter(item => !item.read).length, [state.feed]);
  const visibleFeed = useMemo(() => state.feed.filter(item =>
    (filter === 'All' || !item.read) && (topic === 'All topics' || item.topic === topic)),
    [state.feed, filter, topic]);
  const banner = state.feed.find(item => item.priority === 'high' && !item.dismissed && !item.read);

  // Stable callbacks let memoized rows and preference controls skip renders
  // when unrelated state changes (e.g. filters or routing logs).
  const markRead = useCallback((id: string) => dispatch({ type: 'read', id }), []);
  const changePreference = useCallback((topic: Topic, channel: Channel, enabled: boolean) =>
    dispatch({ type: 'preference', topic, channel, enabled }), []);

  function emit(index: number) {
    const event = createEvent(index);
    setLastEvent(event);
    const decision = routeEvent(event, state.preferences);
    dispatch({ type: 'receive', event });
    setStatus(decision.routed.length
      ? 'Event routed to ' + decision.routed.join(', ') + '.'
      : 'Event received; all channels suppressed by preferences.');
  }

  function replay() {
    if (!lastEvent) return;
    dispatch({ type: 'receive', event: lastEvent });
    setStatus('Duplicate event replayed. No additional notification or delivery record.');
  }

  return <>
    <header className="topbar"><div className="topbar-inner"><a className="brand" href="./"><span className="brand-icon" aria-hidden="true">↗</span> relay<span>.</span></a><span className="header-label">Communications center</span></div></header>
    <main>
      <div className="page-heading"><div><h1>Notifications</h1><p>Manage updates and how you receive them.</p></div><UnreadCount count={unread} /></div>
      {banner && <section className="banner" aria-label="Important account notification">
        <span className="glyph alert" aria-hidden="true">!</span>
        <div><strong>{banner.title}</strong><p>{banner.body}</p></div>
        <button className="quiet" onClick={() => dispatch({ type: 'dismissBanner', id: banner.id })}>Dismiss</button>
      </section>}
      {!storageOk && <p role="alert" className="hint">Preferences apply now, but this browser could not save them.</p>}
      <div className="layout">
        <section className="panel inbox" aria-labelledby="inbox-heading">
          <div className="section-heading"><h2 id="inbox-heading">Inbox</h2>
          <button className="quiet" disabled={!unread} onClick={() => dispatch({ type: 'readAll' })}>Mark all as read</button></div>
          <div className="filters">
            <div className="segmented" role="group" aria-label="Read status">
              {(['All', 'Unread'] as const).map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
            </div>
            <select aria-label="Filter by topic" value={topic} onChange={event => setTopic(event.target.value as Topic | 'All topics')}>
              <option>All topics</option>{topics.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          <NotificationFeed items={visibleFeed} onRead={markRead} />
        </section>
        <aside className="sidebar">
          <PreferencesPanel preferences={state.preferences} onChange={changePreference} />
          <LivePanel {...live} />
          <DeliveryLab onEmit={emit} onReplay={replay} canReplay={!!lastEvent} deliveries={state.deliveries} />
        </aside>
      </div>
      <p className="status" role="status" aria-live="polite">{status}</p>
    </main>
    <ToastStack toasts={live.toasts} dismiss={live.dismiss} />
  </>;
}
