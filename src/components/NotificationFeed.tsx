import { memo } from 'react';
import type { Notification } from '../domain/notifications.ts';

type RowProps = { item: Notification; onRead: (id: string) => void };
const glyphs = { 'Property updates': '⌂', Messages: '✉', Account: '!' };

// Memoize individual rows, not the entire screen. Stable callbacks and
// structural sharing mean reading one notification leaves other rows unchanged.
const NotificationRow = memo(function NotificationRow({ item, onRead }: RowProps) {
  return (
    <li className={'notification ' + (!item.read ? 'unread' : '')}>
      <span className={'glyph ' + (item.priority === 'high' ? 'alert' : '')} aria-hidden="true">{glyphs[item.topic]}</span>
      <div className="notification-content">
        <div className="meta">{item.id.startsWith('live-') ? 'Live · ' : ''}{item.topic} · <time dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>
        <h3>{item.title}{!item.read && <span className="dot" aria-label="Unread" />}</h3>
        <p>{item.body}</p>
      </div>
      {!item.read && <button className="quiet" onClick={() => onRead(item.id)} aria-label={'Mark ' + item.title + ' as read'}>Mark read</button>}
    </li>
  );
});

// Presentational component: receives already-filtered data; no duplicate state.
export function NotificationFeed({ items, onRead }: { items: Notification[]; onRead: RowProps['onRead'] }) {
  return items.length ? (
    <ul className="feed">{items.map(item => <NotificationRow key={item.id} item={item} onRead={onRead} />)}</ul>
  ) : <div className="empty"><h3>You're all caught up</h3><p>No notifications match this view.</p></div>;
}
